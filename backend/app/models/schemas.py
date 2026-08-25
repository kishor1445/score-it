from pydantic import BaseModel, Field, EmailStr, BeforeValidator
from typing import Annotated, Optional, List
from datetime import datetime
from enum import Enum

# Helper to validate and serialize MongoDB ObjectIds
PyObjectId = Annotated[str, BeforeValidator(str)]

class UserRole(str, Enum):
    ADMIN = "admin"       # Score It Employee / Super Admin
    STAFF = "staff"       # Professor / Teacher
    STUDENT = "student"   # Exam Taker

class DeviceStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REVOKED = "revoked"

class ExamStatus(str, Enum):
    DRAFT = "draft"
    PUBLISHED = "published"
    ACTIVE = "active"
    COMPLETED = "completed"
    EVALUATED = "evaluated"

class SubmissionStatus(str, Enum):
    STARTED = "started"
    SUBMITTED = "submitted"
    GRADED = "graded"

class QuestionType(str, Enum):
    MCQ = "mcq"
    SHORT_ANSWER = "short_answer"
    DESCRIPTIVE = "descriptive"

# --- USER SCHEMAS ---

class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: UserRole

class UserCreate(UserBase):
    password: str
    university_id: Optional[str] = None
    departments: Optional[List[str]] = None
    assigned_classes: Optional[List[str]] = None
    class_role: Optional[str] = None
    is_active: bool = True

class StaffCSVCreate(BaseModel):
    name: str
    email: EmailStr
    departments: List[str]  # e.g., ["Computer Science", "ECE"]
    assigned_classes: Optional[List[str]] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class PasswordChange(BaseModel):
    old_password: str
    new_password: str

class UserResponse(UserBase):
    id: PyObjectId = Field(alias="_id")
    is_temp_password: bool
    is_active: bool
    university_id: Optional[str] = None
    departments: Optional[List[str]] = None
    assigned_classes: Optional[List[str]] = None
    class_role: Optional[str] = None
    created_at: datetime

    class Config:
        populate_by_name = True

# --- UNIVERSITY SCHEMAS ---

class UniversityCreate(BaseModel):
    name: str
    domain: str

class UniversityResponse(UniversityCreate):
    id: PyObjectId = Field(alias="_id")
    is_active: bool
    created_at: datetime

    class Config:
        populate_by_name = True

# --- EXAM SCHEMAS ---

class QuestionCreate(BaseModel):
    question_id: str
    text: str
    options: Optional[List[str]] = None  # Required for MCQ
    correct_answer: str                  # Reference rubric or actual correct option
    variants: Optional[List[str]] = None # Alternative phrasings

class QuestionResponse(QuestionCreate):
    pass

class SectionCreate(BaseModel):
    section_id: str
    title: str
    type: QuestionType
    marks_per_question: float
    questions: List[QuestionCreate]

class SectionResponse(BaseModel):
    section_id: str
    title: str
    type: QuestionType
    marks_per_question: float
    questions: List[QuestionResponse]

class ExamCreate(BaseModel):
    title: str
    description: str
    schedule_time: datetime
    duration_minutes: int
    department: str
    target_class: str
    sections: List[SectionCreate]

class ExamResponse(BaseModel):
    id: PyObjectId = Field(alias="_id")
    title: str
    description: str
    university_id: PyObjectId
    creator_id: PyObjectId
    schedule_time: datetime
    duration_minutes: int
    department: str
    target_class: str
    status: ExamStatus
    sections: List[SectionResponse]

    class Config:
        populate_by_name = True

# --- SUBMISSION SCHEMAS ---

class AnswerSchema(BaseModel):
    question_id: str
    student_answer: str

class ScoreBreakdown(BaseModel):
    question_id: str
    score: float
    agent_feedback: str
    confidence_level: float

class SubmissionScore(BaseModel):
    total_score: float
    max_score: float
    breakdown: List[ScoreBreakdown]

class SubmissionCreate(BaseModel):
    exam_id: str
    answers: List[AnswerSchema]

class SubmissionResponse(BaseModel):
    id: PyObjectId = Field(alias="_id")
    exam_id: PyObjectId
    student_id: PyObjectId
    device_mac: str
    answers: List[AnswerSchema]
    started_at: datetime
    submitted_at: Optional[datetime] = None
    status: SubmissionStatus
    scores: Optional[SubmissionScore] = None

    class Config:
        populate_by_name = True

# --- DEVICE SCHEMAS ---

class SystemInfoSchema(BaseModel):
    os: str
    cpu: str
    ram_gb: float
    hostname: str

class DeviceRegister(BaseModel):
    mac_address: str
    system_info: SystemInfoSchema
    app_hash: str

class DeviceResponse(BaseModel):
    id: PyObjectId = Field(alias="_id")
    student_id: PyObjectId
    mac_address: str
    system_info: SystemInfoSchema
    app_hash: str
    status: DeviceStatus
    approved_by: Optional[PyObjectId] = None
    approved_at: Optional[datetime] = None

    class Config:
        populate_by_name = True
