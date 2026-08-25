"use client";

import React, { useState, useEffect } from "react";
import { ApiService, UserSession } from "../lib/api";

export default function Home() {
  // Session States
  const [user, setUser] = useState<UserSession | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Auth Inputs
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Password Change Inputs
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Admin University Management Inputs
  const [uniName, setUniName] = useState("");
  const [uniDomain, setUniDomain] = useState("");
  const [universities, setUniversities] = useState<any[]>([]);
  const [selectedUniId, setSelectedUniId] = useState("");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [uploadResult, setUploadResult] = useState<any | null>(null);

  // --- ADVANCED SUPER-ADMIN STATES ---
  const [activeAdminTab, setActiveAdminTab] = useState<"universities" | "staff">("universities");
  const [selectedTenant, setSelectedTenant] = useState<any | null>(null);
  const [tenantStaffList, setTenantStaffList] = useState<any[]>([]);
  const [adminOverlaySuccess, setAdminOverlaySuccess] = useState<string | null>(null);
  const [adminOverlayError, setAdminOverlayError] = useState<string | null>(null);

  // --- STAFF PORTAL STATES ---
  const [activeStaffTab, setActiveStaffTab] = useState<"exams" | "devices" | "grades" | "students">("exams");
  const [staffExams, setStaffExams] = useState<any[]>([]);
  const [pendingDevices, setPendingDevices] = useState<any[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [examSubmissions, setExamSubmissions] = useState<any[]>([]);
  const [staffStudents, setStaffStudents] = useState<any[]>([]);
  
  // Student Creation States for Staff
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentEmail, setNewStudentEmail] = useState("");
  const [newStudentClass, setNewStudentClass] = useState("");
  const [studentCsvFile, setStudentCsvFile] = useState<File | null>(null);
  const [studentUploadResult, setStudentUploadResult] = useState<any | null>(null);

  // Multi-Stage Exam Creator Wizard States
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [newExamTitle, setNewExamTitle] = useState("");
  const [newExamDesc, setNewExamDesc] = useState("");
  const [newExamDuration, setNewExamDuration] = useState(60);
  const [newExamDate, setNewExamDate] = useState("");
  const [newExamDepartment, setNewExamDepartment] = useState("");
  const [newExamClassTarget, setNewExamClassTarget] = useState("");
  const [questionMethod, setQuestionMethod] = useState<"manual" | "ai">("manual");
  const [examSections, setExamSections] = useState<any[]>([]);
  
  // Wizard Current Section State
  const [secTitle, setSecTitle] = useState("");
  const [secType, setSecType] = useState<"mcq" | "descriptive">("mcq");
  const [secMarks, setSecMarks] = useState(5);
  const [aiQuestionCount, setAiQuestionCount] = useState(3);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [manualQuestionText, setManualQuestionText] = useState("");
  const [manualCorrectAnswer, setManualCorrectAnswer] = useState("");
  const [manualOptions, setManualOptions] = useState<string[]>(["", "", "", ""]);

  // Grade Override States
  const [activeSubmissionReview, setActiveSubmissionReview] = useState<any | null>(null);
  const [overrideQuestionId, setOverrideQuestionId] = useState("");
  const [overrideScore, setOverrideScore] = useState<number>(0);

  // --- STUDENT PORTAL STATES ---
  const [activeStudentTab, setActiveStudentTab] = useState<"upcoming" | "history">("upcoming");
  const [studentExams, setStudentExams] = useState<any[]>([]);
  const [studentSubmissions, setStudentSubmissions] = useState<any[]>([]);
  
  // Exam-Taking Sandbox States
  const [activeExamToTake, setActiveExamToTake] = useState<any | null>(null);
  const [sandboxAnswers, setSandboxAnswers] = useState<Record<string, string>>({});
  const [activeSubReviewForStudent, setActiveSubReviewForStudent] = useState<any | null>(null);

  const [istTime, setIstTime] = useState<string>("");
  
  // Super Admin University Search & Staff Form States
  const [uniSearch, setUniSearch] = useState("");
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffDepartments, setNewStaffDepartments] = useState("");
  const [newStaffClasses, setNewStaffClasses] = useState("");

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

  // --- LIFECYCLE & SYNC INITIALIZERS ---
  
  useEffect(() => {
    const cachedToken = localStorage.getItem("token");
    const cachedUser = ApiService.getCachedUser();
    
    if (cachedToken && cachedUser) {
      setToken(cachedToken);
      setUser(cachedUser);
      triggerSync(cachedUser);
    } else {
      setLoading(false);
    }
  }, []);

  const triggerSync = (currentUser: UserSession) => {
    setLoading(true);
    ApiService.getMe()
      .then(async (freshUser) => {
        setUser(freshUser);
        if (!freshUser.is_temp_password) {
          if (freshUser.role === "admin") {
            await loadUniversities();
          } else if (freshUser.role === "staff") {
            await syncStaffDashboard();
          } else if (freshUser.role === "student") {
            await syncStudentDashboard();
          }
        }
      })
      .catch(() => {
        handleLogout();
      })
      .finally(() => setLoading(false));
  };

  // Load Universities for Super Admin
  const loadUniversities = async () => {
    try {
      const list = await ApiService.listUniversities();
      setUniversities(list);
      if (list.length > 0 && !selectedUniId) {
        setSelectedUniId(list[0]._id || list[0].id);
      }
    } catch (err: any) {
      console.error("Failed to load university tenants", err);
    }
  };

  // Staff Sync
  const syncStaffDashboard = async () => {
    try {
      const examsList = await ApiService.listExams();
      setStaffExams(examsList);
      
      const devicesList = await ApiService.listPendingDevices();
      setPendingDevices(devicesList);

      const studentsList = await ApiService.listStudents();
      setStaffStudents(studentsList);
    } catch (err) {
      console.error("Failed to sync Staff Dashboard data", err);
    }
  };

  // Student Sync
  const syncStudentDashboard = async () => {
    try {
      const examsList = await ApiService.listExams();
      setStudentExams(examsList);
      
      const subsList = await ApiService.listMySubmissions();
      setStudentSubmissions(subsList);
    } catch (err) {
      console.error("Failed to sync Student Dashboard data", err);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await ApiService.login(email, password);
      setToken(data.access_token);
      setUser(data.user);
      
      if (!data.user.is_temp_password) {
        if (data.user.role === "admin") {
          await loadUniversities();
        } else if (data.user.role === "staff") {
          await syncStaffDashboard();
        } else if (data.user.role === "student") {
          await syncStudentDashboard();
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    ApiService.logout();
    setUser(null);
    setToken(null);
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setUploadResult(null);
    setCsvFile(null);
    setSelectedTenant(null);
    setTenantStaffList([]);
    setStaffStudents([]);
    setStudentUploadResult(null);
    setActiveSubmissionReview(null);
    setActiveExamToTake(null);
    setSandboxAnswers({});
    setActiveSubReviewForStudent(null);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword !== confirmPassword) {
      setErrorMessage("New passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await ApiService.changePassword(oldPassword, newPassword);
      setSuccessMessage("Password successfully updated! Your account is now active.");
      
      const freshUser = await ApiService.getMe();
      setUser(freshUser);
      
      if (freshUser.role === "admin") {
        await loadUniversities();
      } else if (freshUser.role === "staff") {
        await syncStaffDashboard();
      } else if (freshUser.role === "student") {
        await syncStudentDashboard();
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to change password.");
    } finally {
      setLoading(false);
    }
  };

  // --- INDIAN STANDARD TIME (IST) DATE FORMATTING HELPER ---
  const formatToIST = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour12: true,
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    }) + " (IST)";
  };

  // --- ADVANCED SUPER-ADMIN OPERATIONS ---

  const handleCreateUniversity = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await ApiService.createUniversity(uniName, uniDomain);
      setSuccessMessage(`University "${res.name}" registered successfully!`);
      setUniName("");
      setUniDomain("");
      await loadUniversities();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to create university.");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleUniversityActive = async (universityId: string) => {
    setErrorMessage(null);
    try {
      const res = await ApiService.toggleUniversityActive(universityId);
      setSuccessMessage(res.message);
      await loadUniversities();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to toggle university status.");
    }
  };

  const handleLoadTenantStaff = async (tenant: any) => {
    setSelectedTenant(tenant);
    setAdminOverlaySuccess(null);
    setAdminOverlayError(null);
    try {
      const staffList = await ApiService.listUniversityStaff(tenant._id || tenant.id);
      setTenantStaffList(staffList);
    } catch (err: any) {
      setAdminOverlayError(err.message || "Failed to query staff directory.");
    }
  };

  const handleToggleStaffActive = async (staffId: string) => {
    setAdminOverlaySuccess(null);
    setAdminOverlayError(null);
    try {
      const res = await ApiService.toggleStaffActive(staffId);
      setAdminOverlaySuccess(res.message);
      // Reload active drawer
      const freshList = await ApiService.listUniversityStaff(selectedTenant._id || selectedTenant.id);
      setTenantStaffList(freshList);
    } catch (err: any) {
      setAdminOverlayError(err.message || "Failed to toggle staff status.");
    }
  };

  const handleDeleteStaff = async (staffId: string) => {
    if (!confirm("Are you sure you want to completely delete this staff account?")) return;
    setAdminOverlaySuccess(null);
    setAdminOverlayError(null);
    try {
      const res = await ApiService.deleteStaff(staffId);
      setAdminOverlaySuccess(res.message);
      // Reload active drawer
      const freshList = await ApiService.listUniversityStaff(selectedTenant._id || selectedTenant.id);
      setTenantStaffList(freshList);
    } catch (err: any) {
      setAdminOverlayError(err.message || "Failed to delete staff.");
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;
    setAdminOverlaySuccess(null);
    setAdminOverlayError(null);

    if (!newStaffName || !newStaffEmail || !newStaffDepartments) {
      setAdminOverlayError("Please fill in Name, Email, and Departments.");
      return;
    }

    setLoading(true);
    try {
      const depts = newStaffDepartments.split(/[,;]/).map(d => d.trim()).filter(Boolean);
      const classes = newStaffClasses.split(/[,;]/).map(c => c.trim()).filter(Boolean);
      const res = await ApiService.createStaff(selectedTenant._id || selectedTenant.id, newStaffName, newStaffEmail, depts, classes);
      setAdminOverlaySuccess(`Staff account successfully created! Temp password: ${res.staff.temp_password}`);
      setNewStaffName("");
      setNewStaffEmail("");
      setNewStaffDepartments("");
      setNewStaffClasses("");
      
      // Reload active staff roster list
      const freshList = await ApiService.listUniversityStaff(selectedTenant._id || selectedTenant.id);
      setTenantStaffList(freshList);
    } catch (err: any) {
      setAdminOverlayError(err.message || "Failed to register staff account.");
    } finally {
      setLoading(false);
    }
  };

  const handleCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setUploadResult(null);
    setLoading(true);
    try {
      const targetUniId = selectedTenant ? (selectedTenant._id || selectedTenant.id) : selectedUniId;
      if (!targetUniId) {
        throw new Error("No university tenant selected.");
      }
      const res = await ApiService.uploadStaffCsv(targetUniId, csvFile!);
      setUploadResult(res);
      setSuccessMessage(`CSV Upload processed! ${res.created_count} staff accounts created.`);
      setCsvFile(null);
      if (selectedTenant) {
        const freshList = await ApiService.listUniversityStaff(selectedTenant._id || selectedTenant.id);
        setTenantStaffList(freshList);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to process CSV file.");
    } finally {
      setLoading(false);
    }
  };

  // --- STAFF ACTIONS (EXAM MANAGEMENT) ---

  const handleApproveDevice = async (deviceId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await ApiService.approveDevice(deviceId);
      setSuccessMessage("Student device physical signature successfully approved.");
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to approve device.");
    }
  };

  const handlePublishExam = async (examId: string) => {
    setErrorMessage(null);
    try {
      await ApiService.publishExam(examId);
      setSuccessMessage("Exam catalog published successfully.");
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to publish exam.");
    }
  };

  const handleActivateExam = async (examId: string) => {
    setErrorMessage(null);
    try {
      await ApiService.activateExam(examId);
      setSuccessMessage("Exam active. Secure client keys unlocked.");
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to activate exam.");
    }
  };

  const handleLoadSubmissions = async (examId: string) => {
    setSelectedExamId(examId);
    setErrorMessage(null);
    try {
      const list = await ApiService.listExamSubmissions(examId);
      setExamSubmissions(list);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to fetch student answers.");
    }
  };

  const handleOverrideGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await ApiService.overrideGrade(activeSubmissionReview._id, overrideQuestionId, overrideScore);
      setSuccessMessage("Score override successfully updated in DB.");
      
      const freshList = await ApiService.listExamSubmissions(selectedExamId);
      setExamSubmissions(freshList);
      
      const freshSub = freshList.find((s) => s._id === activeSubmissionReview._id);
      setActiveSubmissionReview(freshSub || null);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to apply override.");
    }
  };

  // Staff-led Student Account Actions
  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setStudentUploadResult(null);
    
    if (!newStudentName || !newStudentEmail || !newStudentClass) {
      setErrorMessage("Please fill in Name, Email, and Class.");
      return;
    }

    setLoading(true);
    try {
      const res = await ApiService.createStudent(newStudentName, newStudentEmail, newStudentClass);
      setSuccessMessage(`Student account "${res.student.name}" successfully created with temporary password: ${res.student.temp_password}`);
      setNewStudentName("");
      setNewStudentEmail("");
      setNewStudentClass("");
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to register student.");
    } finally {
      setLoading(false);
    }
  };

  const handleStudentCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setStudentUploadResult(null);

    if (!studentCsvFile) {
      setErrorMessage("Please select a student CSV file.");
      return;
    }

    setLoading(true);
    try {
      const res = await ApiService.uploadStudentsCsv(studentCsvFile);
      setStudentUploadResult(res);
      setSuccessMessage(`Student bulk registry complete. Generated ${res.created_count} student accounts.`);
      setStudentCsvFile(null);
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to process CSV.");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStudentActive = async (studentId: string) => {
    setErrorMessage(null);
    try {
      const res = await ApiService.toggleStudentActive(studentId);
      setSuccessMessage(res.message);
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to toggle student active status.");
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (!confirm("Are you sure you want to completely delete this student account?")) return;
    setErrorMessage(null);
    try {
      const res = await ApiService.deleteStudent(studentId);
      setSuccessMessage(res.message);
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to delete student.");
    }
  };

  // Exam Creator Wizard Helpers
  const handleAddManualQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuestionText || !manualCorrectAnswer) return;

    const newQuestion = {
      question_id: `q_${Date.now()}`,
      text: manualQuestionText,
      options: secType === "mcq" ? [...manualOptions] : null,
      correct_answer: manualCorrectAnswer,
      variants: [manualQuestionText]
    };

    const existingSecIdx = examSections.findIndex((s) => s.title === secTitle);
    if (existingSecIdx !== -1) {
      const updated = [...examSections];
      updated[existingSecIdx].questions.push(newQuestion);
      setExamSections(updated);
    } else {
      setExamSections([
        ...examSections,
        {
          section_id: `sec_${Date.now()}`,
          title: secTitle,
          type: secType,
          marks_per_question: secMarks,
          questions: [newQuestion]
        }
      ]);
    }

    setManualQuestionText("");
    setManualCorrectAnswer("");
    setManualOptions(["", "", "", ""]);
  };

  const handleTriggerAIGenerator = async () => {
    if (!secTitle) {
      alert("Please specify a section title first.");
      return;
    }
    setIsGeneratingAI(true);
    setErrorMessage(null);
    try {
      const generatedSection = await ApiService.simulateAiGeneration(secTitle, secType, aiQuestionCount, secMarks);
      setExamSections([...examSections, generatedSection]);
      setSuccessMessage(`AI Engine successfully generated ${aiQuestionCount} questions.`);
    } catch (err: any) {
      setErrorMessage(err.message || "AI Generator timed out.");
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleSaveExam = async (shouldPublish = false) => {
    if (!newExamTitle || examSections.length === 0 || !newExamDate || !newExamDepartment || !newExamClassTarget) {
      alert("Please fill in all details (Title, scheduled date, department scope, target class) and add at least one question section.");
      return;
    }
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const newExam = {
        title: `${newExamTitle} [${newExamDepartment} - ${newExamClassTarget}]`,
        description: newExamDesc,
        schedule_time: new Date(newExamDate).toISOString(),
        duration_minutes: newExamDuration,
        department: newExamDepartment,
        target_class: newExamClassTarget,
        sections: examSections
      };
      const createdExam = await ApiService.createExam(newExam);
      
      if (shouldPublish) {
        await ApiService.publishExam(createdExam._id || createdExam.id);
        setSuccessMessage(`Exam "${newExamTitle}" saved and Published successfully!`);
      } else {
        setSuccessMessage(`Exam "${newExamTitle}" saved as Draft.`);
      }
      setIsExamModalOpen(false);
      
      // Reset Creator States
      setNewExamTitle("");
      setNewExamDesc("");
      setNewExamDuration(60);
      setNewExamDate("");
      setNewExamDepartment("");
      setNewExamClassTarget("");
      setExamSections([]);
      setWizardStep(1);
      
      await syncStaffDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to save exam context.");
    }
  };

  // Open exam modal wrapper
  const triggerOpenExamModal = () => {
    setNewExamTitle("");
    setNewExamDesc("");
    setNewExamDate("");
    setNewExamDuration(60);
    setExamSections([]);
    setWizardStep(1);
    setIsExamModalOpen(true);
    // Auto-select first department if staff has one
    if (user?.departments && user.departments.length > 0) {
      setNewExamDepartment(user.departments[0]);
    }
    // Auto-select first assigned class if staff has one
    if (user?.assigned_classes && user.assigned_classes.length > 0) {
      setNewExamClassTarget(user.assigned_classes[0]);
    }
  };

  // --- STUDENT ACTIONS ---

  const handleLoadExamSandbox = (exam: any) => {
    setActiveExamToTake(exam);
    setSandboxAnswers({});
  };

  const handleSandboxSubmit = async () => {
    if (!activeExamToTake) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    
    const formattedAnswers = Object.entries(sandboxAnswers).map(([q_id, ans]) => ({
      question_id: q_id,
      student_answer: ans
    }));

    setLoading(true);
    try {
      await ApiService.submitExam(activeExamToTake._id, formattedAnswers);
      setSuccessMessage(`Exam "${activeExamToTake.title}" submitted successfully! AI agents are grading.`);
      setActiveExamToTake(null);
      await syncStudentDashboard();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit exam.");
    } finally {
      setLoading(false);
    }
  };

  // --- RENDERS ---

  if (loading && !user) {
    return (
      <div style={{ display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "20px" }}>
        <div style={{ width: "50px", height: "50px", border: "5px solid rgba(255,255,255,0.05)", borderTopColor: "#7c3aed", borderRadius: "50%", animation: "spin 1s linear infinite" }}></div>
        <p className="text-muted" style={{ fontFamily: "var(--font-mono)", fontSize: "0.9rem" }}>SECURELY LOADING PORTAL ENVIRONMENT...</p>
        <style jsx global>{`
          @keyframes spin { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    );
  }

  // View 1: Not Logged In - Render Auth Screen
  if (!user) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "1.5rem" }}>
        <div className="mesh-bg"></div>
        <div className="glass-card animate-fade-in glow-border" style={{ width: "100%", maxWidth: "450px" }}>
          
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <h1 className="text-gradient" style={{ fontSize: "2.5rem", fontWeight: 800, marginBottom: "0.25rem" }}>SCORE IT</h1>
            <p className="text-muted" style={{ fontSize: "0.85rem", letterSpacing: "0.05em", textTransform: "uppercase", fontWeight: 600 }}>
              Agentic AI Exam & Secure Proctoring Client
            </p>
          </div>

          {errorMessage && (
            <div style={{ padding: "0.8rem", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "#ef4444", borderRadius: "8px", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
              ⚠️ {errorMessage}
            </div>
          )}

          <form onSubmit={handleLogin}>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input 
                type="email" 
                className="form-input" 
                placeholder="name@school.edu" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: "2rem" }}>
              <label className="form-label">Password</label>
              <input 
                type="password" 
                className="form-input" 
                placeholder="••••••••••••" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
              Sign In to Environment
            </button>
          </form>

          <div style={{ marginTop: "1.5rem", textAlign: "center", fontSize: "0.8rem", color: "var(--text-dim)" }}>
            Super-Admin credentials: <code style={{ color: "#06b6d4" }}>admin@scoreit.com / admin123</code>
          </div>
        </div>
      </main>
    );
  }

  // View 2: Forced Password Update (is_temp_password === true)
  if (user.is_temp_password) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "1.5rem" }}>
        <div className="mesh-bg"></div>
        <div className="glass-card animate-fade-in glow-border" style={{ width: "100%", maxWidth: "500px" }}>
          
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="badge badge-pending" style={{ marginBottom: "1rem" }}>Action Required</span>
            <h2 className="text-gradient-purple" style={{ fontSize: "1.8rem", fontWeight: 700 }}>Initialize Your Password</h2>
            <p className="text-muted" style={{ fontSize: "0.9rem", marginTop: "0.5rem" }}>
              You are logging in with a temporary password. For security, please initialize a permanent password to activate your account.
            </p>
          </div>

          {errorMessage && (
            <div style={{ padding: "0.8rem", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "#ef4444", borderRadius: "8px", fontSize: "0.85rem", marginBottom: "1.5rem" }}>
              ⚠️ {errorMessage}
            </div>
          )}

          <form onSubmit={handlePasswordChange}>
            <div className="form-group">
              <label className="form-label">Current Temporary Password</label>
              <input 
                type="password" 
                className="form-input" 
                placeholder="Enter current password" 
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">New Password</label>
              <input 
                type="password" 
                className="form-input" 
                placeholder="Choose strong password" 
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: "2rem" }}>
              <label className="form-label">Confirm New Password</label>
              <input 
                type="password" 
                className="form-input" 
                placeholder="Confirm strong password" 
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <div style={{ display: "flex", gap: "10px" }}>
              <button type="button" onClick={handleLogout} className="btn btn-secondary" style={{ flex: 1 }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ flex: 2 }}>
                Activate Account
              </button>
            </div>
          </form>
        </div>
      </main>
    );
  }

  // View 3: SUPER-ADMIN PORTAL (Score It Employees)
  if (user.role === "admin") {
    const filteredUniversities = universities.filter(uni => 
      uni.name.toLowerCase().includes(uniSearch.toLowerCase()) || 
      uni.domain.toLowerCase().includes(uniSearch.toLowerCase())
    );

    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <div className="mesh-bg"></div>

        {/* Global Navigation */}
        <header className="glass-card" style={{ borderRadius: "0 0 16px 16px", padding: "1rem 2rem", display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
            <span style={{ fontSize: "1.5rem", fontWeight: 800, color: "#fff", letterSpacing: "-0.03em" }}>SCORE <span style={{ color: "#8b5cf6" }}>IT</span></span>
            <span className="badge badge-success" style={{ fontSize: "0.65rem", padding: "2px 8px" }}>Super Admin</span>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.8rem", background: "rgba(124,58,237,0.1)", color: "#a78bfa", padding: "4px 10px", borderRadius: "12px", border: "1px solid rgba(124,58,237,0.2)" }}>
              ⏱️ {istTime || "IST CLOCK"}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            <div style={{ textAlign: "right" }}>
              <p style={{ fontSize: "0.85rem", fontWeight: 600 }}>{user.name}</p>
              <p style={{ fontSize: "0.75rem", color: "var(--text-dim)" }}>Score It Operations</p>
            </div>
            <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}>
              Sign Out
            </button>
          </div>
        </header>

        {/* Main Console Grid */}
        <main style={{ flex: 1, padding: "2rem", display: "grid", gridTemplateColumns: "1fr 1.5fr", gap: "2rem", maxWidth: "1400px", width: "100%", margin: "0 auto", overflow: "hidden" }}>
          
          {/* Left Column: Tenant Lists & University Registrations */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", overflowY: "auto", paddingRight: "5px" }}>
            <div>
              <h1 style={{ fontSize: "1.75rem", fontWeight: 800 }}>Super-Admin Console</h1>
              <p className="text-muted" style={{ fontSize: "0.85rem", marginTop: "3px" }}>Register and suspend university licenses globally.</p>
            </div>

            {successMessage && (
              <div className="animate-fade-in" style={{ padding: "0.75rem", background: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.15)", color: "#10b981", borderRadius: "8px", fontSize: "0.8rem" }}>
                ✓ {successMessage}
              </div>
            )}
            {errorMessage && (
              <div className="animate-fade-in" style={{ padding: "0.75rem", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.15)", color: "#ef4444", borderRadius: "8px", fontSize: "0.8rem" }}>
                ⚠️ {errorMessage}
              </div>
            )}

            {/* University Creator */}
            <div className="glass-card glow-border" style={{ padding: "1.25rem" }}>
              <h3 style={{ fontSize: "1.05rem", fontWeight: 700, marginBottom: "1rem", color: "#a78bfa" }}>Register New University Tenant</h3>
              
              <form onSubmit={handleCreateUniversity} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontSize: "0.75rem" }}>University Name</label>
                  <input type="text" className="form-input" placeholder="e.g. Stanford University" value={uniName} onChange={(e) => setUniName(e.target.value)} required />
                </div>
                <div className="form-group" style={{ marginBottom: "10px" }}>
                  <label className="form-label" style={{ fontSize: "0.75rem" }}>Approved Domain Name</label>
                  <input type="text" className="form-input" placeholder="e.g. stanford.edu" value={uniDomain} onChange={(e) => setUniDomain(e.target.value)} required />
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: "100%", padding: "0.5rem" }}>
                  Provision Tenant Database
                </button>
              </form>
            </div>

            {/* University Directory List */}
            <div className="glass-card" style={{ padding: "1.25rem", flex: 1, display: "flex", flexDirection: "column", gap: "12px", minHeight: "350px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ fontSize: "1.05rem", fontWeight: 700 }}>School Tenants ({universities.length})</h3>
              </div>

              {/* Search Box */}
              <input 
                type="text" 
                className="form-input" 
                placeholder="🔍 Search tenants by name or domain..." 
                value={uniSearch}
                onChange={(e) => setUniSearch(e.target.value)}
                style={{ fontSize: "0.8rem", padding: "0.4rem 0.8rem" }}
              />
              
              <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px", maxHeight: "400px" }}>
                {filteredUniversities.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "2rem 1rem", color: "var(--text-dim)", fontStyle: "italic", fontSize: "0.8rem" }}>
                    No matching tenants found.
                  </div>
                ) : (
                  filteredUniversities.map((uni) => {
                    const isActive = uni.is_active !== false;
                    const isSelected = selectedTenant && (selectedTenant._id === uni._id || selectedTenant.id === uni.id);
                    return (
                      <div 
                        key={uni.id || uni._id} 
                        style={{ 
                          padding: "0.85rem", 
                          background: isSelected ? "rgba(124, 58, 237, 0.05)" : "rgba(255,255,255,0.01)", 
                          border: isSelected ? "1px solid rgba(124, 58, 237, 0.3)" : "1px solid rgba(255,255,255,0.03)", 
                          borderRadius: "10px", 
                          display: "flex", 
                          justifyContent: "space-between", 
                          alignItems: "center",
                          transition: "all 0.2s ease-in-out"
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <p style={{ fontWeight: 600, fontSize: "0.9rem" }}>{uni.name}</p>
                            <span className={`badge ${isActive ? "badge-success" : "badge-danger"}`} style={{ fontSize: "0.55rem", padding: "1px 4px" }}>
                              {isActive ? "Active" : "Suspended"}
                            </span>
                          </div>
                          <code style={{ fontSize: "0.7rem", color: "#06b6d4" }}>@{uni.domain}</code>
                        </div>
                        
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button 
                            onClick={() => handleLoadTenantStaff(uni)} 
                            className={`btn ${isSelected ? "btn-primary" : "btn-secondary"}`} 
                            style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 600 }}
                          >
                            Manage Roster →
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Selected Tenant Command Center Workspace */}
          <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
            {!selectedTenant ? (
              <div className="glass-card animate-fade-in" style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "3rem", textAlign: "center", gap: "1.5rem", border: "1px dashed rgba(255,255,255,0.05)" }}>
                <div style={{ fontSize: "3.5rem" }}>🏢</div>
                <div>
                  <h3 style={{ fontSize: "1.3rem", fontWeight: 700 }}>Tenant Workspace Offline</h3>
                  <p className="text-muted" style={{ fontSize: "0.85rem", marginTop: "5px", maxWidth: "400px" }}>
                    Select a university tenant directory card from the left database browser to activate the live Command Center.
                  </p>
                </div>
              </div>
            ) : (
              <div className="glass-card glow-border animate-fade-in" style={{ flex: 1, display: "flex", flexDirection: "column", gap: "1.25rem", overflowY: "auto", border: "1px solid rgba(124, 58, 237, 0.15)", padding: "1.5rem" }}>
                
                {/* Workspace Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid rgba(255,255,255,0.05)", paddingBottom: "1rem" }}>
                  <div>
                    <h2 className="text-gradient" style={{ fontSize: "1.6rem", fontWeight: 800 }}>{selectedTenant.name} Command Center</h2>
                    <code style={{ fontSize: "0.75rem", color: "#06b6d4" }}>Domain: @{selectedTenant.domain}</code>
                  </div>
                  
                  <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                    <span className={`badge ${selectedTenant.is_active !== false ? "badge-success" : "badge-danger"}`} style={{ fontSize: "0.7rem", padding: "3px 8px" }}>
                      {selectedTenant.is_active !== false ? "License Active" : "License Suspended"}
                    </span>
                    <button 
                      onClick={() => handleToggleUniversityActive(selectedTenant._id || selectedTenant.id)}
                      className={`btn ${selectedTenant.is_active !== false ? "btn-danger" : "btn-primary"}`}
                      style={{ padding: "6px 12px", fontSize: "0.75rem", fontWeight: 700 }}
                    >
                      {selectedTenant.is_active !== false ? "🔒 Suspend Tenant" : "🔓 Reactivate Tenant"}
                    </button>
                  </div>
                </div>

                {/* Sub-notifications */}
                {adminOverlaySuccess && (
                  <div style={{ padding: "0.6rem 1rem", background: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.15)", color: "#10b981", borderRadius: "8px", fontSize: "0.8rem" }}>
                    ✓ {adminOverlaySuccess}
                  </div>
                )}
                {adminOverlayError && (
                  <div style={{ padding: "0.6rem 1rem", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.15)", color: "#ef4444", borderRadius: "8px", fontSize: "0.8rem" }}>
                    ⚠️ {adminOverlayError}
                  </div>
                )}

                {/* Provision Form Section (Split: Manual on Left, Bulk on Right) */}
                <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "1.25rem", background: "rgba(0,0,0,0.15)", padding: "1rem", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.02)" }}>
                  
                  {/* Manual Creation */}
                  <div style={{ borderRight: "1px solid rgba(255,255,255,0.05)", paddingRight: "1.25rem" }}>
                    <h4 style={{ fontSize: "0.85rem", fontWeight: 700, color: "#a78bfa", marginBottom: "8px", textTransform: "uppercase" }}>➕ Register Staff Single</h4>
                    <form onSubmit={handleCreateStaff} style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="Full Name (e.g. Dr. Rajesh)" 
                        value={newStaffName} 
                        onChange={(e) => setNewStaffName(e.target.value)} 
                        style={{ fontSize: "0.75rem", padding: "0.35rem 0.6rem" }}
                        required 
                      />
                      <input 
                        type="email" 
                        className="form-input" 
                        placeholder="Email Address" 
                        value={newStaffEmail} 
                        onChange={(e) => setNewStaffEmail(e.target.value)} 
                        style={{ fontSize: "0.75rem", padding: "0.35rem 0.6rem" }}
                        required 
                      />
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="Departments (split by semicolon, e.g. ECE; CS)" 
                        value={newStaffDepartments} 
                        onChange={(e) => setNewStaffDepartments(e.target.value)} 
                        style={{ fontSize: "0.75rem", padding: "0.35rem 0.6rem" }}
                        required 
                      />
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="Assigned Classes (split by semicolon, e.g. Class-A; Class-B)" 
                        value={newStaffClasses} 
                        onChange={(e) => setNewStaffClasses(e.target.value)} 
                        style={{ fontSize: "0.75rem", padding: "0.35rem 0.6rem" }}
                      />
                      <button type="submit" className="btn btn-primary" style={{ padding: "0.35rem", fontSize: "0.75rem", fontWeight: 700 }}>
                        Deploy Professor Profile
                      </button>
                    </form>
                  </div>

                  {/* Bulk Provision */}
                  <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div>
                      <h4 style={{ fontSize: "0.85rem", fontWeight: 700, color: "#06b6d4", marginBottom: "8px", textTransform: "uppercase" }}>🚀 CSV Bulk Loader</h4>
                      <input 
                        type="file" 
                        accept=".csv"
                        onChange={(e) => setCsvFile(e.target.files ? e.target.files[0] : null)}
                        className="form-input"
                        style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem", marginBottom: "5px" }}
                      />
                      <small className="text-muted" style={{ fontSize: "0.65rem", display: "block" }}>
                        Columns: <code>name</code>, <code>email</code>, <code>departments</code> (semicolon-separated), <code>classes</code> (semicolon-separated).
                      </small>
                    </div>
                    <button 
                      onClick={handleCsvUpload} 
                      className="btn btn-secondary" 
                      style={{ padding: "0.35rem", fontSize: "0.75rem", fontWeight: 700, marginTop: "5px" }}
                      disabled={!csvFile}
                    >
                      🚀 Process CSV Roster
                    </button>
                  </div>
                </div>

                {/* Staff catalog directory table */}
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "10px", minHeight: "250px" }}>
                  <h4 style={{ fontSize: "0.9rem", fontWeight: 700 }}>Tenant Staff Directory catalog ({tenantStaffList.length})</h4>
                  
                  <div style={{ flex: 1, overflowY: "auto", border: "1px solid rgba(255,255,255,0.03)", borderRadius: "8px", background: "rgba(0,0,0,0.1)" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.8rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid rgba(255,255,255,0.05)", color: "var(--text-dim)", background: "rgba(255,255,255,0.01)" }}>
                          <th style={{ padding: "10px" }}>NAME</th>
                          <th style={{ padding: "10px" }}>EMAIL</th>
                          <th style={{ padding: "10px" }}>DEPARTMENTS</th>
                          <th style={{ padding: "10px" }}>ASSIGNED CLASSES</th>
                          <th style={{ padding: "10px" }}>STATUS</th>
                          <th style={{ padding: "10px", textAlign: "right" }}>ACTIONS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tenantStaffList.length === 0 ? (
                          <tr>
                            <td colSpan={6} style={{ padding: "2rem", textAlign: "center", color: "var(--text-dim)", fontStyle: "italic" }}>
                              No staff accounts registered inside this tenant.
                            </td>
                          </tr>
                        ) : (
                          tenantStaffList.map((staff) => {
                            const isActive = staff.is_active !== false;
                            return (
                              <tr key={staff.id || staff._id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                                <td style={{ padding: "10px", fontWeight: 600 }}>{staff.name}</td>
                                <td style={{ padding: "10px" }}><code>{staff.email}</code></td>
                                <td style={{ padding: "10px" }}>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                    {staff.departments.map((d: string, dIdx: number) => (
                                      <span key={dIdx} style={{ fontSize: "0.6rem", background: "rgba(124,58,237,0.08)", color: "#a78bfa", padding: "1px 6px", borderRadius: "4px" }}>{d}</span>
                                    ))}
                                  </div>
                                </td>
                                <td style={{ padding: "10px" }}>
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                                    {(staff.assigned_classes || []).map((c: string, cIdx: number) => (
                                      <span key={cIdx} style={{ fontSize: "0.6rem", background: "rgba(6,182,212,0.08)", color: "#22d3ee", padding: "1px 6px", borderRadius: "4px" }}>{c}</span>
                                    ))}
                                    {(!staff.assigned_classes || staff.assigned_classes.length === 0) && (
                                      <span style={{ fontSize: "0.6rem", color: "var(--text-dim)", fontStyle: "italic" }}>None</span>
                                    )}
                                  </div>
                                </td>
                                <td style={{ padding: "10px" }}>
                                  <span className={`badge ${isActive ? "badge-success" : "badge-danger"}`} style={{ fontSize: "0.55rem", padding: "2px 6px" }}>
                                    {isActive ? "Active" : "Suspended"}
                                  </span>
                                </td>
                                <td style={{ padding: "10px", textAlign: "right", display: "flex", gap: "4px", justifyContent: "flex-end" }}>
                                  <button onClick={() => handleToggleStaffActive(staff.id || staff._id)} className="btn btn-secondary" style={{ padding: "3px 6px", fontSize: "0.65rem", fontWeight: 600 }}>
                                    {isActive ? "Suspend" : "Activate"}
                                  </button>
                                  <button onClick={() => handleDeleteStaff(staff.id || staff._id)} className="btn btn-danger" style={{ padding: "3px 6px", fontSize: "0.65rem", fontWeight: 600 }}>
                                    Delete
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // View 4: FULL STAFF PORTAL
  if (user.role === "staff") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <div className="mesh-bg"></div>
        <header className="glass-card" style={{ borderRadius: "0 0 16px 16px", padding: "1rem 2rem", display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.5rem", fontWeight: 800, color: "#fff" }}>SCORE <span style={{ color: "#8b5cf6" }}>IT</span></span>
            <span className="badge badge-pending" style={{ fontSize: "0.65rem" }}>Staff Portal</span>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem", background: "rgba(124,58,237,0.1)", color: "#a78bfa", padding: "3px 8px", borderRadius: "10px", border: "1px solid rgba(124,58,237,0.2)", marginLeft: "10px" }}>
              ⏱️ {istTime || "IST CLOCK"}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            <div style={{ textAlign: "right" }}>
              <p style={{ fontSize: "0.85rem", fontWeight: 600 }}>Professor {user.name}</p>
              <p style={{ fontSize: "0.75rem", color: "#a78bfa" }}>Scope: {user.departments?.join(", ") || "Engineering"}</p>
            </div>
            <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}>
              Sign Out
            </button>
          </div>
        </header>

        <main style={{ flex: 1, padding: "2rem", display: "flex", flexDirection: "column", gap: "2rem", maxWidth: "1200px", width: "100%", margin: "0 auto" }}>
          
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            <div>
              <h1 style={{ fontSize: "2rem", fontWeight: 800 }}>Professor's Exam Suite</h1>
              <p className="text-muted" style={{ fontSize: "0.95rem" }}>Manage active exam sessions, approve hardware tokens, and registry student rosters.</p>
            </div>
            <button onClick={triggerOpenExamModal} className="btn btn-primary" style={{ padding: "0.75rem 2rem" }}>
              ➕ Construct Proctored Exam
            </button>
          </div>

          {successMessage && (
            <div style={{ padding: "1rem", background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.2)", color: "#10b981", borderRadius: "8px", fontSize: "0.9rem" }}>
              ✓ {successMessage}
            </div>
          )}
          {errorMessage && (
            <div style={{ padding: "1rem", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "#ef4444", borderRadius: "8px", fontSize: "0.9rem" }}>
              ⚠️ {errorMessage}
            </div>
          )}

          {/* Navigation Tabs */}
          <div style={{ display: "flex", gap: "10px", borderBottom: "1px solid rgba(255,255,255,0.05)", paddingBottom: "10px" }}>
            <button 
              onClick={() => { setActiveStaffTab("exams"); syncStaffDashboard(); }} 
              className={`btn ${activeStaffTab === "exams" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1.25rem", fontSize: "0.9rem" }}
            >
              📝 Exams Catalog
            </button>
            <button 
              onClick={() => { setActiveStaffTab("devices"); syncStaffDashboard(); }} 
              className={`btn ${activeStaffTab === "devices" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1.25rem", fontSize: "0.9rem" }}
            >
              💻 Real-time Proctor Approvals
              {pendingDevices.length > 0 && <span style={{ marginLeft: "8px", background: "#ef4444", color: "#fff", padding: "1px 6px", borderRadius: "50%", fontSize: "0.7rem" }}>{pendingDevices.length}</span>}
            </button>
            <button 
              onClick={() => { setActiveStaffTab("grades"); }} 
              className={`btn ${activeStaffTab === "grades" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1.25rem", fontSize: "0.9rem" }}
            >
              📊 Submissions & Grades review
            </button>
            <button 
              onClick={() => { setActiveStaffTab("students"); syncStaffDashboard(); }} 
              className={`btn ${activeStaffTab === "students" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "0.5rem 1.25rem", fontSize: "0.9rem" }}
            >
              🎓 Student Directory
            </button>
          </div>

          {/* Panel A: Exams Manager */}
          {activeStaffTab === "exams" && (
            <div className="dashboard-grid">
              
              {/* Draft Exams Card */}
              <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <h3 style={{ fontSize: "1.15rem", fontWeight: 700 }}>Draft Configurations ({staffExams.filter(e => e.status === "draft").length})</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "400px", overflowY: "auto" }}>
                  {staffExams.filter(e => e.status === "draft").length === 0 ? (
                    <p style={{ fontStyle: "italic", color: "var(--text-dim)", textAlign: "center", padding: "2rem" }}>No draft configurations found.</p>
                  ) : (
                    staffExams.filter(e => e.status === "draft").map((exam) => (
                      <div key={exam._id} style={{ padding: "1.25rem", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)", borderRadius: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <p style={{ fontWeight: 700, fontSize: "1rem" }}>{exam.title}</p>
                          <p className="text-muted" style={{ fontSize: "0.8rem", marginTop: "3px" }}>
                            IST Target Date: {formatToIST(exam.schedule_time)}
                          </p>
                          <p className="text-muted" style={{ fontSize: "0.75rem", marginTop: "3px" }}>Duration: {exam.duration_minutes}m | Sections: {exam.sections.length}</p>
                        </div>
                        <button onClick={() => handlePublishExam(exam._id)} className="btn btn-primary" style={{ padding: "0.4rem 1.25rem", fontSize: "0.85rem" }}>
                          🚀 Publish Catalog
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Published & Active Exams Card */}
              <div className="glass-card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <h3 style={{ fontSize: "1.15rem", fontWeight: 700 }}>Published & Active Sessions ({staffExams.filter(e => e.status !== "draft").length})</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "400px", overflowY: "auto" }}>
                  {staffExams.filter(e => e.status !== "draft").length === 0 ? (
                    <p style={{ fontStyle: "italic", color: "var(--text-dim)", textAlign: "center", padding: "2rem" }}>No active sessions.</p>
                  ) : (
                    staffExams.filter(e => e.status !== "draft").map((exam) => (
                      <div key={exam._id} style={{ padding: "1.25rem", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)", borderRadius: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div>
                          <p style={{ fontWeight: 700, fontSize: "1rem" }}>{exam.title}</p>
                          <p className="text-muted" style={{ fontSize: "0.8rem", marginTop: "3px" }}>
                            IST Target Date: {formatToIST(exam.schedule_time)}
                          </p>
                          <p className="text-muted" style={{ fontSize: "0.75rem", marginTop: "3px" }}>
                            Status: <span style={{ color: exam.status === "active" ? "#10b981" : "#06b6d4", fontWeight: 700 }}>{exam.status.toUpperCase()}</span>
                          </p>
                        </div>
                        {exam.status === "published" && (
                          <button onClick={() => handleActivateExam(exam._id)} className="btn btn-danger" style={{ padding: "0.4rem 1.25rem", fontSize: "0.85rem" }}>
                            ⚡ Open Exam Key
                          </button>
                        )}
                        {exam.status === "active" && (
                          <span className="badge badge-success">Accepting Submissions</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          )}

          {/* Panel B: Device Proctor Approver */}
          {activeStaffTab === "devices" && (
            <div className="glass-card">
              <h3 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1rem" }}>Pending Hardware Authorization Registry</h3>
              <p className="text-muted" style={{ fontSize: "0.85rem", marginBottom: "1.5rem" }}>
                Students launching the Tauri proctor client will lock down their OS and request hardware approval. 
                Approve their physical MAC address signatures here to unlock their exam viewports.
              </p>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid rgba(255,255,255,0.05)", color: "var(--text-dim)" }}>
                      <th style={{ padding: "12px" }}>STUDENT DETAILS</th>
                      <th style={{ padding: "12px" }}>PHYSICAL MAC</th>
                      <th style={{ padding: "12px" }}>OPERATING SYSTEM</th>
                      <th style={{ padding: "12px" }}>INTEGRITY HASH</th>
                      <th style={{ padding: "12px", textAlign: "right" }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingDevices.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ padding: "3rem", textAlign: "center", color: "var(--text-dim)", fontStyle: "italic" }}>
                          No pending proctor authorization requests found.
                        </td>
                      </tr>
                    ) : (
                      pendingDevices.map((dev) => (
                        <tr key={dev._id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                          <td style={{ padding: "12px", fontWeight: 600 }}>{dev.system_info.hostname}</td>
                          <td style={{ padding: "12px" }}><code style={{ color: "#06b6d4" }}>{dev.mac_address}</code></td>
                          <td style={{ padding: "12px" }}>{dev.system_info.os} (RAM: {dev.system_info.ram_gb}GB)</td>
                          <td style={{ padding: "12px" }}><code style={{ fontSize: "0.75rem" }}>{dev.app_hash.substring(0, 10)}...</code></td>
                          <td style={{ padding: "12px", textAlign: "right" }}>
                            <button onClick={() => handleApproveDevice(dev._id)} className="btn btn-primary" style={{ padding: "0.35rem 1rem", fontSize: "0.85rem" }}>
                              ✓ Authorize Student
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Panel C: Grades Audit Panel */}
          {activeStaffTab === "grades" && (
            <div className="glass-card">
              <h3 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1.5rem" }}>Graded Scripts & Audit Ledger</h3>
              
              <div className="form-group" style={{ maxWidth: "500px" }}>
                <label className="form-label">Select Active/Completed Exam</label>
                <select 
                  value={selectedExamId}
                  onChange={(e) => handleLoadSubmissions(e.target.value)}
                  className="form-input"
                  style={{ cursor: "pointer" }}
                >
                  <option value="">-- Choose exam catalog --</option>
                  {staffExams.map((exam) => (
                    <option key={exam._id} value={exam._id}>
                      {exam.title} ({exam.status.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              {selectedExamId && (
                <div style={{ overflowX: "auto", marginTop: "1.5rem" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid rgba(255,255,255,0.05)", color: "var(--text-dim)" }}>
                        <th style={{ padding: "12px" }}>STUDENT DETAILS</th>
                        <th style={{ padding: "12px" }}>SUBMITTED AT (IST)</th>
                        <th style={{ padding: "12px" }}>AI CONSENSUS SCORE</th>
                        <th style={{ padding: "12px", textAlign: "right" }}>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {examSubmissions.length === 0 ? (
                        <tr>
                          <td colSpan={4} style={{ padding: "2rem", textAlign: "center", color: "var(--text-dim)", fontStyle: "italic" }}>
                            No submissions received for this exam context.
                          </td>
                        </tr>
                      ) : (
                        examSubmissions.map((sub) => (
                          <tr key={sub._id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                            <td style={{ padding: "12px", fontWeight: 600 }}>{sub.device_mac}</td>
                            <td style={{ padding: "12px" }}>{formatToIST(sub.submitted_at)}</td>
                            <td style={{ padding: "12px", fontWeight: 700, color: "#10b981" }}>
                              {sub.scores.total_score} / {sub.scores.max_score}
                            </td>
                            <td style={{ padding: "12px", textAlign: "right" }}>
                              <button onClick={() => { setActiveSubmissionReview(sub); setOverrideScore(sub.scores.total_score); }} className="btn btn-secondary" style={{ padding: "0.35rem 1rem", fontSize: "0.85rem" }}>
                                👁️ Audit AI Transcript
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Panel D: Staff-Led Student Accounts */}
          {activeStaffTab === "students" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
              <div className="dashboard-grid">
                
                {/* Form Creator */}
                <div className="glass-card glow-border" style={{ height: "fit-content" }}>
                  <h3 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: "1.5rem", color: "#a78bfa" }}>Create Single Student Account</h3>
                  
                  <form onSubmit={handleCreateStudent}>
                    <div className="form-group">
                      <label className="form-label">Full Name</label>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="e.g. Rahul Sharma" 
                        value={newStudentName}
                        onChange={(e) => setNewStudentName(e.target.value)}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">Email Address</label>
                      <input 
                        type="email" 
                        className="form-input" 
                        placeholder="e.g. rahul@stanford.edu" 
                        value={newStudentEmail}
                        onChange={(e) => setNewStudentEmail(e.target.value)}
                        required
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "2rem" }}>
                      <label className="form-label">Active Class Assignment</label>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="e.g. Class-A" 
                        value={newStudentClass}
                        onChange={(e) => setNewStudentClass(e.target.value)}
                        required
                      />
                    </div>

                    <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                      Provision Student Account
                    </button>
                  </form>
                </div>

                {/* Bulk Uploader */}
                <div className="glass-card" style={{ height: "fit-content" }}>
                  <h3 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: "1.5rem" }}>Bulk Deploy Student Directory</h3>
                  
                  <form onSubmit={handleStudentCsvUpload} style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                    <div className="form-group">
                      <label className="form-label">Select Student CSV File</label>
                      <input 
                        type="file" 
                        accept=".csv"
                        onChange={(e) => setStudentCsvFile(e.target.files ? e.target.files[0] : null)}
                        className="form-input"
                        style={{ padding: "0.5rem 1rem" }}
                        required
                      />
                      <small className="text-muted" style={{ fontSize: "0.75rem", marginTop: "5px" }}>
                        CSV Columns needed: <code>name</code>, <code>email</code>, <code>class_role</code>.
                      </small>
                    </div>

                    <button type="submit" className="btn btn-primary">
                      🚀 Upload and Deploy Students
                    </button>
                  </form>
                </div>

              </div>

              {/* Upload results */}
              {studentUploadResult && (
                <div className="glass-card animate-fade-in" style={{ border: "1px dashed rgba(16, 185, 129, 0.4)" }}>
                  <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#10b981", marginBottom: "1rem" }}>
                    Generated Student Credentials ({studentUploadResult.created_students.length})
                  </h3>
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid rgba(255,255,255,0.05)", color: "var(--text-dim)" }}>
                          <th style={{ padding: "10px" }}>NAME</th>
                          <th style={{ padding: "10px" }}>EMAIL</th>
                          <th style={{ padding: "10px" }}>TEMPORARY PASSWORD</th>
                          <th style={{ padding: "10px" }}>CLASS ROLE</th>
                        </tr>
                      </thead>
                      <tbody>
                        {studentUploadResult.created_students.map((student: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                            <td style={{ padding: "10px", fontWeight: 600 }}>{student.name}</td>
                            <td style={{ padding: "10px" }}><code>{student.email}</code></td>
                            <td style={{ padding: "10px" }}><code style={{ color: "#f59e0b", background: "rgba(245, 158, 11, 0.08)", padding: "2px 6px", borderRadius: "4px" }}>{student.temp_password}</code></td>
                            <td style={{ padding: "10px" }}><span className="badge badge-success" style={{ fontSize: "0.7rem" }}>{student.class_role}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Students List */}
              <div className="glass-card">
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "1.5rem" }}>University Student Directory ({staffStudents.length})</h3>
                
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid rgba(255,255,255,0.05)", color: "var(--text-dim)" }}>
                        <th style={{ padding: "10px" }}>NAME</th>
                        <th style={{ padding: "10px" }}>EMAIL</th>
                        <th style={{ padding: "10px" }}>CLASS ASSIGNMENT</th>
                        <th style={{ padding: "10px" }}>STATUS</th>
                        <th style={{ padding: "10px", textAlign: "right" }}>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staffStudents.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: "2rem", textAlign: "center", color: "var(--text-dim)", fontStyle: "italic" }}>
                            No student profiles registered under your university tenant.
                          </td>
                        </tr>
                      ) : (
                        staffStudents.map((st) => {
                          const isActive = st.is_active !== false;
                          return (
                            <tr key={st.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                              <td style={{ padding: "10px", fontWeight: 600 }}>{st.name}</td>
                              <td style={{ padding: "10px" }}><code>{st.email}</code></td>
                              <td style={{ padding: "10px" }}><span className="badge badge-pending" style={{ fontSize: "0.65rem" }}>{st.class_role}</span></td>
                              <td style={{ padding: "10px" }}>
                                <span className={`badge ${isActive ? "badge-success" : "badge-danger"}`} style={{ fontSize: "0.6rem" }}>
                                  {isActive ? "Active" : "Disabled"}
                                </span>
                              </td>
                              <td style={{ padding: "10px", textAlign: "right", display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                                <button onClick={() => handleToggleStudentActive(st.id)} className="btn btn-secondary" style={{ padding: "4px 8px", fontSize: "0.75rem" }}>
                                  {isActive ? "Disable" : "Enable"}
                                </button>
                                <button onClick={() => handleDeleteStudent(st.id)} className="btn btn-danger" style={{ padding: "4px 8px", fontSize: "0.75rem" }}>
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}

        </main>

        {/* --- DIALOG MODALS (STAFF) --- */}

        {/* Modal 1: Multi-Stage Exam Creator Wizard (Fully Opaque backdrop overlay) */}
        {isExamModalOpen && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(6, 7, 10, 0.98)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem", backdropFilter: "blur(40px)" }}>
            <div className="glass-card glow-border animate-fade-in" style={{ width: "100%", maxWidth: "850px", maxHeight: "90vh", overflowY: "auto", backgroundColor: "#0b0d14", border: "1px solid rgba(255,255,255,0.08)", padding: "2.5rem", borderRadius: "16px", boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
              
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.05)", paddingBottom: "15px", marginBottom: "1.5rem" }}>
                <div>
                  <h2 className="text-gradient" style={{ fontSize: "1.5rem", fontWeight: 800 }}>Construct Proctored Exam</h2>
                  <p className="text-muted" style={{ fontSize: "0.8rem", marginTop: "3px" }}>Stage {wizardStep} of 4 | Indian Standard Time (IST) Zone</p>
                </div>
                <button onClick={() => setIsExamModalOpen(false)} style={{ color: "red", fontSize: "1.5rem" }}>&times;</button>
              </div>

              {/* STAGE 1: EXAM METADATA & SCOPING */}
              {wizardStep === 1 && (
                <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                  <div className="form-group">
                    <label className="form-label">Exam Title</label>
                    <input type="text" className="form-input" placeholder="e.g. Mathematics Midterm" value={newExamTitle} onChange={(e) => setNewExamTitle(e.target.value)} required />
                  </div>
                  
                  <div className="form-group">
                    <label className="form-label">Exam Description</label>
                    <input type="text" className="form-input" placeholder="e.g. Proctored exam covering Integration and Differential Equations" value={newExamDesc} onChange={(e) => setNewExamDesc(e.target.value)} />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                    <div className="form-group">
                      <label className="form-label">Scheduled Date & Time (IST Timezone)</label>
                      <input type="datetime-local" className="form-input" value={newExamDate} onChange={(e) => setNewExamDate(e.target.value)} required />
                      <small className="text-muted" style={{ fontSize: "0.7rem", marginTop: "4px", display: "block" }}>Input target hour strictly in Indian Standard Time (Asia/Kolkata).</small>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Duration (Minutes)</label>
                      <input type="number" className="form-input" value={newExamDuration} onChange={(e) => setNewExamDuration(parseInt(e.target.value))} required />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                    <div className="form-group">
                      <label className="form-label">Scope: Teaching Department</label>
                      <select 
                        value={newExamDepartment} 
                        onChange={(e) => setNewExamDepartment(e.target.value)} 
                        className="form-input"
                        style={{ cursor: "pointer" }}
                        required
                      >
                        <option value="">-- Choose department scope --</option>
                        {user.departments?.map((dept: string, idx: number) => (
                          <option key={idx} value={dept}>{dept}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Scope: Target Class</label>
                      <select 
                        value={newExamClassTarget} 
                        onChange={(e) => setNewExamClassTarget(e.target.value)} 
                        className="form-input"
                        style={{ cursor: "pointer" }}
                        required
                      >
                        <option value="">-- Choose target class --</option>
                        {user.assigned_classes?.map((cls: string, idx: number) => (
                          <option key={idx} value={cls}>{cls}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button 
                    onClick={() => {
                      if (!newExamTitle || !newExamDate || !newExamDepartment || !newExamClassTarget) {
                        alert("Please fill in the Exam Title, Date, Department scope, and Class target.");
                        return;
                      }
                      setWizardStep(2);
                    }} 
                    className="btn btn-primary" 
                    style={{ width: "100%", marginTop: "1.5rem" }}
                  >
                    Proceed to Build Choice (Next) →
                  </button>
                </div>
              )}

              {/* STAGE 2: BUILD METHOD CHOICE */}
              {wizardStep === 2 && (
                <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                  <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#a78bfa" }}>Choose Question Generation Method</h3>
                  
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
                    {/* Card 1: Manual Builder */}
                    <div 
                      onClick={() => setQuestionMethod("manual")}
                      style={{
                        padding: "1.5rem",
                        background: questionMethod === "manual" ? "rgba(124, 58, 237, 0.08)" : "rgba(255,255,255,0.01)",
                        border: questionMethod === "manual" ? "2px solid #8b5cf6" : "1px solid rgba(255,255,255,0.04)",
                        borderRadius: "12px",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                        transition: "all 0.2s ease"
                      }}
                    >
                      <span style={{ fontSize: "2rem" }}>✍️</span>
                      <h4 style={{ fontSize: "1rem", fontWeight: 700 }}>Manual builder</h4>
                      <p className="text-muted" style={{ fontSize: "0.8rem", lineHeight: "1.4" }}>
                        Create the question paper manually. Hand-draft questions, define MCQ option lists, correct answers, and grading rubrics step-by-step.
                      </p>
                    </div>

                    {/* Card 2: AI Auto-generator */}
                    <div 
                      onClick={() => setQuestionMethod("ai")}
                      style={{
                        padding: "1.5rem",
                        background: questionMethod === "ai" ? "rgba(6, 182, 212, 0.08)" : "rgba(255,255,255,0.01)",
                        border: questionMethod === "ai" ? "2px solid #06b6d4" : "1px solid rgba(255,255,255,0.04)",
                        borderRadius: "12px",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                        transition: "all 0.2s ease"
                      }}
                    >
                      <span style={{ fontSize: "2rem" }}>🤖</span>
                      <h4 style={{ fontSize: "1rem", fontWeight: 700 }}>AI Auto-Generator</h4>
                      <p className="text-muted" style={{ fontSize: "0.8rem", lineHeight: "1.4" }}>
                        Harness Agentic AI to synthesize a balanced question bank from reference study files/syllabuses. Shuffles equivalent variants.
                      </p>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "10px", marginTop: "1.5rem" }}>
                    <button onClick={() => setWizardStep(1)} className="btn btn-secondary" style={{ flex: 1 }}>
                      ← Back
                    </button>
                    <button onClick={() => setWizardStep(3)} className="btn btn-primary" style={{ flex: 2 }}>
                      Proceed to Question Builder (Next) →
                    </button>
                  </div>
                </div>
              )}

              {/* STAGE 3: INTERACTIVE QUESTION BUILDER */}
              {wizardStep === 3 && (
                <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                  <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>
                    {questionMethod === "ai" ? "🤖 AI Question Synthesizer" : "✍️ Manual Question Builder"}
                  </h3>

                  {/* Section Config */}
                  <div className="glass-card" style={{ background: "rgba(0,0,0,0.15)", padding: "1.25rem" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: "10px", marginBottom: "1.25rem" }}>
                      <div className="form-group">
                        <label className="form-label">Section Title</label>
                        <input type="text" className="form-input" placeholder="e.g. Section 1: Calculus Fundamentals" value={secTitle} onChange={(e) => setSecTitle(e.target.value)} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Type</label>
                        <select value={secType} onChange={(e) => setSecType(e.target.value as any)} className="form-input" style={{ cursor: "pointer" }}>
                          <option value="mcq">MCQ</option>
                          <option value="descriptive">Descriptive</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Marks/Q</label>
                        <input type="number" className="form-input" value={secMarks} onChange={(e) => setSecMarks(parseFloat(e.target.value))} />
                      </div>
                    </div>

                    {/* METHOD A: AI Auto-generator */}
                    {questionMethod === "ai" ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "12px", border: "1px dashed rgba(6, 182, 212, 0.3)", padding: "1rem", borderRadius: "8px", background: "rgba(6, 182, 212, 0.02)", marginBottom: "1.5rem" }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label">Syllabus Reference Context / Source Text</label>
                          <textarea className="form-input" rows={3} placeholder="Paste reference context here to guide AI agent synthesis..." style={{ fontFamily: "var(--font-sans)", resize: "vertical" }} />
                        </div>
                        <div style={{ display: "flex", gap: "10px", alignItems: "flex-end" }}>
                          <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                            <label className="form-label">AI Questions Count</label>
                            <input type="number" className="form-input" value={aiQuestionCount} onChange={(e) => setAiQuestionCount(parseInt(e.target.value))} />
                          </div>
                          <button type="button" onClick={handleTriggerAIGenerator} className="btn btn-primary" style={{ height: "42px", flex: 2 }} disabled={isGeneratingAI}>
                            {isGeneratingAI ? "🤖 Generating and Reranking..." : "🤖 Simulate AI Question Generator"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* METHOD B: Manual Creator */
                      <div style={{ borderTop: "1px solid rgba(255,255,255,0.03)", paddingTop: "1rem" }}>
                        <div className="form-group">
                          <label className="form-label">Question Text</label>
                          <input type="text" className="form-input" placeholder="Type question..." value={manualQuestionText} onChange={(e) => setManualQuestionText(e.target.value)} />
                        </div>

                        {secType === "mcq" && (
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "1rem" }}>
                            {manualOptions.map((opt, oIdx) => (
                              <input 
                                key={oIdx} 
                                type="text" 
                                className="form-input" 
                                placeholder={`Option ${String.fromCharCode(65 + oIdx)}`} 
                                value={opt} 
                                onChange={(e) => {
                                  const opts = [...manualOptions];
                                  opts[oIdx] = e.target.value;
                                  setManualOptions(opts);
                                }}
                              />
                            ))}
                          </div>
                        )}

                        <div className="form-group">
                          <label className="form-label">{secType === "mcq" ? "Correct Option (A/B/C/D)" : "Reference Rubric/Correct Answer"}</label>
                          <input type="text" className="form-input" placeholder={secType === "mcq" ? "e.g. A" : "Describe grading standards..."} value={manualCorrectAnswer} onChange={(e) => setManualCorrectAnswer(e.target.value)} />
                        </div>

                        <button type="button" onClick={handleAddManualQuestion} className="btn btn-secondary" style={{ width: "100%" }}>
                          ➕ Add Question to Section List
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Sections list summary inside Stage 3 */}
                  <div>
                    <h4 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "8px" }}>Added Sections ({examSections.length})</h4>
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "150px", overflowY: "auto" }}>
                      {examSections.length === 0 ? (
                        <p style={{ fontStyle: "italic", color: "var(--text-dim)", fontSize: "0.8rem" }}>No sections mapped yet. Add questions above.</p>
                      ) : (
                        examSections.map((sec, idx) => (
                          <div key={idx} style={{ padding: "0.5rem 0.75rem", background: "rgba(255,255,255,0.01)", border: "1px solid rgba(255,255,255,0.03)", borderRadius: "6px", display: "flex", justifyContent: "space-between" }}>
                            <span style={{ fontSize: "0.85rem" }}>{sec.title} ({sec.questions.length} Qs)</span>
                            <span className="badge badge-success" style={{ fontSize: "0.6rem" }}>{sec.type}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "10px", marginTop: "1.5rem" }}>
                    <button onClick={() => setWizardStep(2)} className="btn btn-secondary" style={{ flex: 1 }}>
                      ← Back
                    </button>
                    <button 
                      onClick={() => {
                        if (examSections.length === 0) {
                          alert("Please add at least one question section before proceeding.");
                          return;
                        }
                        setWizardStep(4);
                      }} 
                      className="btn btn-primary" 
                      style={{ flex: 2 }}
                    >
                      Proceed to Outline Review (Next) →
                    </button>
                  </div>
                </div>
              )}

              {/* STAGE 4: EXAM SUMMARY & SAVE */}
              {wizardStep === 4 && (
                <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                  <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#10b981" }}>Exam Summary Verification</h3>
                  
                  <div style={{ padding: "1.25rem", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)", borderRadius: "12px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", fontSize: "0.9rem" }}>
                    <p><strong>Title:</strong> {newExamTitle}</p>
                    <p><strong>Scheduled Time (IST):</strong> {formatToIST(newExamDate)}</p>
                    <p><strong>Duration:</strong> {newExamDuration} minutes</p>
                    <p><strong>Department Scope:</strong> {newExamDepartment}</p>
                    <p><strong>Target Class:</strong> {newExamClassTarget}</p>
                    <p><strong>Total Sections:</strong> {examSections.length}</p>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <h4 style={{ fontSize: "1rem", fontWeight: 700 }}>Question Paper Outline</h4>
                    <div style={{ maxHeight: "250px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px" }}>
                      {examSections.map((sec, sIdx) => (
                        <div key={sIdx} style={{ padding: "0.75rem", background: "rgba(0,0,0,0.2)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.02)" }}>
                          <p style={{ fontWeight: 700, fontSize: "0.85rem", color: "#06b6d4" }}>{sec.title} (Marks per Q: {sec.marks_per_question})</p>
                          <ol style={{ paddingLeft: "1.25rem", marginTop: "5px", fontSize: "0.8rem" }}>
                            {sec.questions.map((q: any, qIdx: number) => (
                              <li key={qIdx} style={{ marginBottom: "4px" }}>{q.text}</li>
                            ))}
                          </ol>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "10px", marginTop: "1.5rem" }}>
                    <button onClick={() => setWizardStep(3)} className="btn btn-secondary" style={{ flex: 1 }}>
                      ← Back
                    </button>
                    <button onClick={() => handleSaveExam(false)} className="btn btn-secondary" style={{ flex: 1 }}>
                      💾 Save as Draft
                    </button>
                    <button onClick={() => handleSaveExam(true)} className="btn btn-primary" style={{ flex: 2 }}>
                      🚀 Save & Publish Exam
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>
        )}

        {/* Modal 2: Staff Grades Audit Modal */}
        {activeSubmissionReview && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem" }}>
            <div className="glass-card glow-border animate-fade-in" style={{ width: "100%", maxWidth: "800px", maxHeight: "90vh", overflowY: "auto", backgroundColor: "#0b0d14", border: "1px solid rgba(255,255,255,0.08)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1.5rem" }}>
                <h2 className="text-gradient">Audit Grading Agents Consensus</h2>
                <button onClick={() => { setActiveSubmissionReview(null); setOverrideQuestionId(""); }} style={{ color: "red", fontSize: "1.5rem" }}>&times;</button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                
                {/* Score Summary */}
                <div style={{ padding: "1rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.04)" }}>
                  <p style={{ fontSize: "0.9rem" }}>Student: <strong>{activeSubmissionReview.device_mac}</strong></p>
                  <p style={{ fontSize: "1.2rem", fontWeight: 700, color: "#10b981", marginTop: "5px" }}>
                    Verified Score: {activeSubmissionReview.scores.total_score} / {activeSubmissionReview.scores.max_score}
                  </p>
                </div>

                {/* Rubrics/Consensus Review list */}
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem", maxHeight: "350px", overflowY: "auto" }}>
                  {activeSubmissionReview.scores.breakdown.map((item: any, idx: number) => {
                    const studentAnsObj = activeSubmissionReview.answers.find((a: any) => a.question_id === item.question_id);
                    return (
                      <div key={idx} style={{ padding: "1rem", background: "rgba(0,0,0,0.2)", border: "1px solid rgba(255,255,255,0.03)", borderRadius: "8px" }}>
                        <p style={{ fontWeight: 700, color: "#06b6d4" }}>Question Reference: {item.question_id}</p>
                        <p style={{ fontSize: "0.9rem", margin: "6px 0" }}>Student Answer: <em style={{ color: "#fff" }}>"{studentAnsObj?.student_answer || "No response"}"</em></p>
                        
                        <div className="code-block" style={{ margin: "10px 0", fontSize: "0.75rem" }}>
                          {item.agent_feedback}
                        </div>
                        
                        <p style={{ fontSize: "0.85rem", fontWeight: 700, color: "#10b981" }}>
                          Assigned Score: {item.score} points (AI Confidence: {item.confidence_level * 100}%)
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Override Action Board */}
                <form onSubmit={handleOverrideGrade} style={{ borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "1.5rem", display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: "10px", alignItems: "flex-end" }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Choose Question Reference</label>
                    <select value={overrideQuestionId} onChange={(e) => setOverrideQuestionId(e.target.value)} className="form-input" required>
                      <option value="">-- Choose question --</option>
                      {activeSubmissionReview.scores.breakdown.map((item: any) => (
                        <option key={item.question_id} value={item.question_id}>{item.question_id}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Override Score</label>
                    <input type="number" step="0.5" className="form-input" value={overrideScore} onChange={(e) => setOverrideScore(parseFloat(e.target.value))} required />
                  </div>
                  <button type="submit" className="btn btn-danger" style={{ height: "42px" }}>
                    Apply Grade Override
                  </button>
                </form>

              </div>
            </div>
          </div>
        )}

      </div>
    );
  }

  // View 5: FULL STUDENT WORKSPACE
  if (user.role === "student") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <div className="mesh-bg"></div>
        <header className="glass-card" style={{ borderRadius: "0 0 16px 16px", padding: "1rem 2rem", display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.5rem", fontWeight: 800, color: "#fff" }}>SCORE <span style={{ color: "#8b5cf6" }}>IT</span></span>
            <span className="badge badge-success" style={{ fontSize: "0.65rem", padding: "2px 8px" }}>Student Portal</span>
            <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.75rem", background: "rgba(0,182,212,0.1)", color: "#06b6d4", padding: "3px 8px", borderRadius: "10px", border: "1px solid rgba(0,182,212,0.2)", marginLeft: "10px" }}>
              ⏱️ {istTime || "IST CLOCK"}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            <div style={{ textAlign: "right" }}>
              <p style={{ fontSize: "0.85rem", fontWeight: 600 }}>{user.name}</p>
              <p style={{ fontSize: "0.75rem", color: "#06b6d4" }}>Classroom: {user.class_role}</p>
            </div>
            <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: "0.5rem 1rem", fontSize: "0.85rem" }}>
              Sign Out
            </button>
          </div>
        </header>

        {/* Sandbox exam taking viewport */}
        {activeExamToTake ? (
          <main style={{ flex: 1, padding: "2rem", maxWidth: "800px", width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: "2rem" }}>
            <div className="glass-card glow-border animate-fade-in" style={{ backgroundColor: "#0b0d14", border: "1px solid rgba(255,255,255,0.08)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid rgba(255,255,255,0.05)", paddingBottom: "10px", marginBottom: "1.5rem" }}>
                <div>
                  <h2 style={{ fontSize: "1.5rem", fontWeight: 800 }} className="text-gradient-purple">{activeExamToTake.title}</h2>
                  <p className="text-muted" style={{ fontSize: "0.85rem" }}>{activeExamToTake.description}</p>
                </div>
                <span className="badge badge-pending">Proctored Sandbox</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
                {activeExamToTake.sections.map((section: any, sIdx: number) => (
                  <div key={sIdx} style={{ padding: "1.25rem", background: "rgba(255,255,255,0.01)", border: "1px solid rgba(255,255,255,0.04)", borderRadius: "12px" }}>
                    <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#06b6d4", marginBottom: "1rem" }}>{section.title}</h3>
                    
                    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                      {section.questions.map((q: any, qIdx: number) => (
                        <div key={qIdx} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          <p style={{ fontWeight: 600, fontSize: "0.95rem" }}>Q{qIdx + 1}. {q.text}</p>
                          
                          {section.type === "mcq" ? (
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                              {q.options.map((opt: string, oIdx: number) => {
                                const optLetter = String.fromCharCode(65 + oIdx);
                                const isSelected = sandboxAnswers[q.question_id] === optLetter;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    onClick={() => setSandboxAnswers({ ...sandboxAnswers, [q.question_id]: optLetter })}
                                    className={`btn ${isSelected ? "btn-primary" : "btn-secondary"}`}
                                    style={{ textAlign: "left", justifyContent: "flex-start", padding: "0.6rem 1rem", fontSize: "0.85rem" }}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <textarea
                              className="form-input"
                              rows={4}
                              placeholder="Write your descriptive answer here..."
                              style={{ fontFamily: "var(--font-sans)", resize: "vertical" }}
                              value={sandboxAnswers[q.question_id] || ""}
                              onChange={(e) => setSandboxAnswers({ ...sandboxAnswers, [q.question_id]: e.target.value })}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", gap: "10px", marginTop: "2rem" }}>
                <button onClick={() => { if (confirm("Abort taking? Answers will not be saved.")) setActiveExamToTake(null); }} className="btn btn-secondary" style={{ flex: 1 }}>
                  Cancel Session
                </button>
                <button onClick={handleSandboxSubmit} className="btn btn-primary" style={{ flex: 2 }}>
                  🚀 Submit Exam to AI Agents
                </button>
              </div>
            </div>
          </main>
        ) : (
          /* Student Workspace panels */
          <main style={{ flex: 1, padding: "2rem", display: "flex", flexDirection: "column", gap: "2rem", maxWidth: "1200px", width: "100%", margin: "0 auto" }}>
            
            <div>
              <h1 style={{ fontSize: "2rem", fontWeight: 800 }}>Student Workspace</h1>
              <p className="text-muted" style={{ fontSize: "0.95rem" }}>Launch proctored exams, review graded scripts, and browse statistics.</p>
            </div>

            {successMessage && (
              <div style={{ padding: "1rem", background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.2)", color: "#10b981", borderRadius: "8px", fontSize: "0.9rem" }}>
                ✓ {successMessage}
              </div>
            )}
            {errorMessage && (
              <div style={{ padding: "1rem", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "#ef4444", borderRadius: "8px", fontSize: "0.9rem" }}>
                ⚠️ {errorMessage}
              </div>
            )}

            {/* Navigation Tabs */}
            <div style={{ display: "flex", gap: "10px", borderBottom: "1px solid rgba(255,255,255,0.05)", paddingBottom: "10px" }}>
              <button 
                onClick={() => { setActiveStudentTab("upcoming"); syncStudentDashboard(); }} 
                className={`btn ${activeStudentTab === "upcoming" ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "0.5rem 1.25rem", fontSize: "0.9rem" }}
              >
                📅 Upcoming Exams
              </button>
              <button 
                onClick={() => { setActiveStudentTab("history"); syncStudentDashboard(); }} 
                className={`btn ${activeStudentTab === "history" ? "btn-primary" : "btn-secondary"}`}
                style={{ padding: "0.5rem 1.25rem", fontSize: "0.9rem" }}
              >
                📊 My Exam History
              </button>
            </div>

            {activeStudentTab === "upcoming" && (
              <div className="dashboard-grid">
                {studentExams.filter(e => e.status !== "draft").length === 0 ? (
                  <div className="glass-card" style={{ gridColumn: "1 / -1", textAlign: "center", padding: "4rem 2rem", color: "var(--text-dim)" }}>
                    No examinations currently scheduled or active. Check back later!
                  </div>
                ) : (
                  studentExams.filter(e => e.status !== "draft").map((exam) => {
                    const alreadyTaken = studentSubmissions.some((s) => s.exam_id === exam._id);
                    return (
                      <div key={exam._id} className="glass-card glow-border" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "1.5rem" }}>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "0.5rem" }}>
                            <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>{exam.title}</h3>
                            {exam.status === "active" ? (
                              <span className="badge badge-success">Active Now</span>
                            ) : (
                              <span className="badge badge-pending">Scheduled</span>
                            )}
                          </div>
                          <p className="text-muted" style={{ fontSize: "0.85rem" }}>{exam.description}</p>
                          <p className="text-muted" style={{ fontSize: "0.75rem", marginTop: "10px", fontFamily: "var(--font-mono)" }}>
                            IST Target: {formatToIST(exam.schedule_time)} | Duration: {exam.duration_minutes}m
                          </p>
                        </div>

                        {alreadyTaken ? (
                          <span className="badge badge-success" style={{ width: "100%", justifyContent: "center", padding: "0.6rem" }}>✓ Exam Submitted</span>
                        ) : exam.status === "active" ? (
                          <a 
                            href={`score-it://token=authorized-exam-token-${exam._id}`} 
                            className="btn btn-primary" 
                            style={{ width: "100%", textAlign: "center", display: "block", fontSize: "0.85rem", fontWeight: 700 }}
                          >
                            💻 Launch Secure Client App
                          </a>
                        ) : (
                          <button className="btn btn-secondary" style={{ width: "100%" }} disabled>
                            🔒 Secure Client Locked
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeStudentTab === "history" && (
              <div className="glass-card">
                <h3 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1.5rem" }}>My Graded Transcripts Ledger</h3>
                
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.85rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid rgba(255,255,255,0.05)", color: "var(--text-dim)" }}>
                        <th style={{ padding: "12px" }}>EXAMINATION TITLE</th>
                        <th style={{ padding: "12px" }}>SUBMITTED AT (IST)</th>
                        <th style={{ padding: "12px" }}>PROCTORED MAC</th>
                        <th style={{ padding: "12px" }}>AI GRADED SCORE</th>
                        <th style={{ padding: "12px", textAlign: "right" }}>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentSubmissions.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: "3rem", textAlign: "center", color: "var(--text-dim)", fontStyle: "italic" }}>
                            No examinations taken yet.
                          </td>
                        </tr>
                      ) : (
                        studentSubmissions.map((sub) => {
                          const examObj = studentExams.find((e) => e._id === sub.exam_id) || { title: "CS101: Midterm Exam" };
                          return (
                            <tr key={sub._id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                              <td style={{ padding: "12px", fontWeight: 600 }}>{examObj.title}</td>
                              <td style={{ padding: "12px" }}>{formatToIST(sub.submitted_at)}</td>
                              <td style={{ padding: "12px" }}><code>{sub.device_mac}</code></td>
                              <td style={{ padding: "12px", fontWeight: 700, color: "#10b981" }}>
                                {sub.scores?.total_score} / {sub.scores?.max_score}
                              </td>
                              <td style={{ padding: "12px", textAlign: "right" }}>
                                <button onClick={() => setActiveSubReviewForStudent(sub)} className="btn btn-secondary" style={{ padding: "0.35rem 1rem", fontSize: "0.8rem" }}>
                                  👁️ Review AI Transcript
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          </main>
        )}

        {/* Modal 3: Student Review Grade Transcripts Modal */}
        {activeSubReviewForStudent && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem" }}>
            <div className="glass-card glow-border animate-fade-in" style={{ width: "100%", maxWidth: "750px", maxHeight: "90vh", overflowY: "auto", backgroundColor: "#0b0d14", border: "1px solid rgba(255,255,255,0.08)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1.5rem" }}>
                <h2 className="text-gradient-purple">AI Grade Transcript Report</h2>
                <button onClick={() => setActiveSubReviewForStudent(null)} style={{ color: "red", fontSize: "1.5rem" }}>&times;</button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                <div style={{ padding: "1rem", background: "rgba(255,255,255,0.02)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.04)" }}>
                  <p style={{ fontSize: "1.1rem", fontWeight: 700, color: "#10b981" }}>
                    Your Score: {activeSubReviewForStudent.scores?.total_score} / {activeSubReviewForStudent.scores?.max_score}
                  </p>
                  <small className="text-muted">Proctored MAC Fingerprint: {activeSubReviewForStudent.device_mac}</small>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "1rem", maxHeight: "400px", overflowY: "auto" }}>
                  {activeSubReviewForStudent.scores?.breakdown.map((item: any, idx: number) => {
                    const myAns = activeSubReviewForStudent.answers.find((a: any) => a.question_id === item.question_id);
                    return (
                      <div key={idx} style={{ padding: "1rem", background: "rgba(0,0,0,0.2)", border: "1px solid rgba(255,255,255,0.03)", borderRadius: "8px" }}>
                        <p style={{ fontWeight: 700, color: "#06b6d4" }}>Question Ref: {item.question_id}</p>
                        <p style={{ fontSize: "0.9rem", margin: "6px 0" }}>Your Answer: <em style={{ color: "#fff" }}>"{myAns?.student_answer || "No response"}"</em></p>
                        
                        <div className="code-block" style={{ margin: "10px 0", fontSize: "0.75rem", color: "#a78bfa" }}>
                          {item.agent_feedback}
                        </div>
                        
                        <p style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                          Marks: <span style={{ color: "#10b981" }}>{item.score} points</span>
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    );
  }

  return null;
}
