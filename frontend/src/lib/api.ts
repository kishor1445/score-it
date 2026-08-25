const API_BASE_URL = "http://localhost:8000/api";

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: "admin" | "staff" | "student";
  is_temp_password: boolean;
  university_id?: string | null;
  assigned_classes?: string[] | null;
  class_role?: string | null;
  departments?: string[] | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: UserSession;
}

export class ApiService {
  private static getHeaders(isMultipart = false): HeadersInit {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    const headers: Record<string, string> = {};
    
    if (!isMultipart) {
      headers["Content-Type"] = "application/json";
    }
    
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    
    return headers;
  }

  // --- AUTHENTICATION ---
  
  static async login(username: string, password: string): Promise<LoginResponse> {
    // OAuth2PasswordRequestForm expects x-www-form-urlencoded
    const formData = new URLSearchParams();
    formData.append("username", username);
    formData.append("password", password);

    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Authentication failed. Incorrect credentials.");
    }

    const data: LoginResponse = await response.json();
    if (typeof window !== "undefined") {
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("user", JSON.stringify(data.user));
    }
    return data;
  }

  static logout(): void {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    }
  }

  static getCachedUser(): UserSession | null {
    if (typeof window === "undefined") return null;
    const userStr = localStorage.getItem("user");
    return userStr ? JSON.parse(userStr) : null;
  }

  static async getMe(): Promise<UserSession> {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      this.logout();
      throw new Error("Session expired or invalid.");
    }

    const user: UserSession = await response.json();
    if (typeof window !== "undefined") {
      localStorage.setItem("user", JSON.stringify(user));
    }
    return user;
  }

  static async changePassword(oldPassword: string, newPassword: string): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to update password.");
    }

    // After success, sync cached session is_temp_password flag
    const user = this.getCachedUser();
    if (user) {
      user.is_temp_password = false;
      localStorage.setItem("user", JSON.stringify(user));
    }

    return response.json();
  }

  // --- ADMIN OPERATIONS ---

  static async createUniversity(name: string, domain: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/admin/universities`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ name, domain }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to register university.");
    }

    return response.json();
  }

  static async listUniversities(): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/admin/universities`, {
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to list universities.");
    }

    return response.json();
  }

  static async uploadStaffCsv(universityId: string, csvFile: File): Promise<any> {
    const formData = new FormData();
    formData.append("file", csvFile);

    const response = await fetch(`${API_BASE_URL}/admin/universities/${universityId}/staff/upload`, {
      method: "POST",
      headers: this.getHeaders(true),
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to parse staff CSV file.");
    }

    return response.json();
  }

  static async createStaff(universityId: string, name: string, email: string, departments: string[], assignedClasses: string[]): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/admin/universities/${universityId}/staff`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ name, email, departments, assigned_classes: assignedClasses }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to create staff account.");
    }

    return response.json();
  }

  // --- EXAM OPERATIONS ---

  static async createExam(examData: any): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/exams`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify(examData),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to create exam.");
    }
    return response.json();
  }

  static async listExams(): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/exams`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to fetch exams.");
    }
    return response.json();
  }

  static async publishExam(examId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/exams/${examId}/publish`, {
      method: "POST",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to publish exam.");
    }
    return response.json();
  }

  static async activateExam(examId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/exams/${examId}/activate`, {
      method: "POST",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to activate exam.");
    }
    return response.json();
  }

  static async simulateAiGeneration(sectionTitle: string, questionType: string, count: number, marks: number): Promise<any> {
    const response = await fetch(
      `${API_BASE_URL}/exams/generate?section_title=${encodeURIComponent(sectionTitle)}&question_type=${questionType}&count=${count}&marks=${marks}`,
      {
        method: "POST",
        headers: this.getHeaders(),
      }
    );
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "AI question generation simulator failed.");
    }
    return response.json();
  }

  // --- DEVICE PROCTORING OPERATIONS ---

  static async listPendingDevices(): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/devices/pending`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to load pending proctored devices.");
    }
    return response.json();
  }

  static async approveDevice(deviceId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/devices/${deviceId}/approve`, {
      method: "POST",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to approve device.");
    }
    return response.json();
  }

  // --- SUBMISSIONS & GRADES OPERATIONS ---

  static async submitExam(examId: string, answers: any[]): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/submissions`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ exam_id: examId, answers }),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to submit examination.");
    }
    return response.json();
  }

  static async listMySubmissions(): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/submissions/my`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to fetch graded transcripts.");
    }
    return response.json();
  }

  static async listExamSubmissions(examId: string): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/submissions/exam/${examId}`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to list student submission transcripts.");
    }
    return response.json();
  }

  static async overrideGrade(submissionId: string, questionId: string, overrideScore: number): Promise<any> {
    const response = await fetch(
      `${API_BASE_URL}/submissions/${submissionId}/override?question_id=${questionId}&override_score=${overrideScore}`,
      {
        method: "POST",
        headers: this.getHeaders(),
      }
    );
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to update grade override.");
    }
    return response.json();
  }

  // --- ADVANCED SUPER-ADMIN OPERATIONS ---

  static async toggleUniversityActive(universityId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/admin/universities/${universityId}/toggle-active`, {
      method: "POST",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to toggle university status.");
    }
    return response.json();
  }

  static async listUniversityStaff(universityId: string): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/admin/universities/${universityId}/staff`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to fetch university staff roster.");
    }
    return response.json();
  }

  static async toggleStaffActive(staffId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/admin/staff/${staffId}/toggle-active`, {
      method: "POST",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to toggle staff status.");
    }
    return response.json();
  }

  static async deleteStaff(staffId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/admin/staff/${staffId}`, {
      method: "DELETE",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to delete staff account.");
    }
    return response.json();
  }

  // --- STAFF-LED STUDENT OPERATIONS ---

  static async createStudent(name: string, email: string, classRole: string): Promise<any> {
    const formData = new FormData();
    formData.append("name", name);
    formData.append("email", email);
    formData.append("class_role", classRole);

    const response = await fetch(`${API_BASE_URL}/staff/students`, {
      method: "POST",
      headers: this.getHeaders(true),
      body: formData,
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to create student account.");
    }
    return response.json();
  }

  static async uploadStudentsCsv(csvFile: File): Promise<any> {
    const formData = new FormData();
    formData.append("file", csvFile);

    const response = await fetch(`${API_BASE_URL}/staff/students/upload`, {
      method: "POST",
      headers: this.getHeaders(true),
      body: formData,
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to parse bulk student CSV.");
    }
    return response.json();
  }

  static async listStudents(): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/staff/students`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to list student directory.");
    }
    return response.json();
  }

  static async toggleStudentActive(studentId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/staff/students/${studentId}/toggle-active`, {
      method: "POST",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to toggle student account status.");
    }
    return response.json();
  }

  static async deleteStudent(studentId: string): Promise<any> {
    const response = await fetch(`${API_BASE_URL}/staff/students/${studentId}`, {
      method: "DELETE",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || "Failed to remove student profile.");
    }
    return response.json();
  }
}
