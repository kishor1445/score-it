from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from app.core.database import get_database
from app.api.deps import RoleChecker
from app.models.schemas import UserRole, UserCreate, UserResponse
from app.core.security import get_password_hash
from bson import ObjectId
from datetime import datetime, timezone
import csv
import io
import secrets
import string
from typing import List, Optional

router = APIRouter()
staff_checker = RoleChecker([UserRole.STAFF])

# Helper to generate a random 10-character temp password
def generate_temp_password() -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(10))

@router.post("/students", status_code=status.HTTP_201_CREATED)
async def create_student(
    name: str = Form(...),
    email: str = Form(...),
    class_role: str = Form(...),
    current_user: dict = Depends(staff_checker)
):
    db = get_database()
    
    university_id = current_user.get("university_id")
    if not university_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Staff member not bound to any university tenant"
        )
        
    email = email.strip().lower()
    name = name.strip()
    class_role = class_role.strip()
    
    # Check if student email already exists
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User account with this email already exists"
        )
        
    temp_password = generate_temp_password()
    pwd_hash = get_password_hash(temp_password)
    
    # DEV ONLY: print password to console
    print(f"\n[DEV ONLY] Generated password for single student account ({email}): {temp_password}\n")
    
    student_doc = {
        "email": email,
        "name": name,
        "password_hash": pwd_hash,
        "role": UserRole.STUDENT.value,
        "is_temp_password": True,
        "is_active": True,
        "university_id": ObjectId(university_id),
        "class_role": class_role,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.users.insert_one(student_doc)
    return {
        "message": "Student account provisioned successfully",
        "student": {
            "name": name,
            "email": email,
            "class_role": class_role,
            "temp_password": temp_password
        }
    }

@router.get("/students", status_code=status.HTTP_200_OK)
async def list_students(current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    university_id = current_user.get("university_id")
    if not university_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Staff member not bound to any university tenant"
        )
        
    cursor = db.users.find({
        "university_id": ObjectId(university_id),
        "role": UserRole.STUDENT.value
    })
    students = await cursor.to_list(length=200)
    
    formatted = []
    for s in students:
        formatted.append({
            "id": str(s["_id"]),
            "email": s["email"],
            "name": s["name"],
            "role": s["role"],
            "is_temp_password": s["is_temp_password"],
            "is_active": s.get("is_active", True),
            "class_role": s.get("class_role", ""),
            "created_at": s["created_at"]
        })
    return formatted

@router.post("/students/{student_id}/toggle-active", status_code=status.HTTP_200_OK)
async def toggle_student_active(student_id: str, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    student = await db.users.find_one({"_id": ObjectId(student_id), "role": UserRole.STUDENT.value})
    if not student:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student account not found"
        )
        
    new_status = not student.get("is_active", True)
    await db.users.update_one(
        {"_id": ObjectId(student_id)},
        {"$set": {"is_active": new_status}}
    )
    return {"message": f"Student account status toggled to: {'active' if new_status else 'disabled'}", "is_active": new_status}

@router.delete("/students/{student_id}", status_code=status.HTTP_200_OK)
async def delete_student(student_id: str, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    result = await db.users.delete_one({"_id": ObjectId(student_id), "role": UserRole.STUDENT.value})
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student account not found"
        )
    return {"message": "Student account successfully removed from university catalog"}

@router.post("/students/upload", status_code=status.HTTP_201_CREATED)
async def upload_students_csv(
    file: UploadFile = File(...),
    current_user: dict = Depends(staff_checker)
):
    db = get_database()
    
    university_id = current_user.get("university_id")
    if not university_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Staff member not bound to any university tenant"
        )
        
    content = await file.read()
    try:
        csv_file = io.StringIO(content.decode("utf-8"))
        reader = csv.DictReader(csv_file)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to parse CSV file. Ensure it is encoded in UTF-8."
        )
        
    created_students = []
    skipped_students = []
    
    for row in reader:
        email = row.get("email")
        name = row.get("name")
        class_role = row.get("class_role")
        
        if not email or not name or not class_role:
            skipped_students.append({"row": row, "reason": "Missing email, name, or class_role"})
            continue
            
        email = email.strip().lower()
        name = name.strip()
        class_role = class_role.strip()
        
        # Check if already exists
        existing_user = await db.users.find_one({"email": email})
        if existing_user:
            skipped_students.append({"email": email, "reason": "User account already exists"})
            continue
            
        temp_password = generate_temp_password()
        pwd_hash = get_password_hash(temp_password)
        
        # DEV ONLY: print password to console
        print(f"\n[DEV ONLY] Generated password for CSV uploaded student account ({email}): {temp_password}\n")
        
        student_doc = {
            "email": email,
            "name": name,
            "password_hash": pwd_hash,
            "role": UserRole.STUDENT.value,
            "is_temp_password": True,
            "is_active": True,
            "university_id": ObjectId(university_id),
            "class_role": class_role,
            "created_at": datetime.now(timezone.utc)
        }
        
        await db.users.insert_one(student_doc)
        created_students.append({
            "name": name,
            "email": email,
            "temp_password": temp_password,
            "class_role": class_role
        })
        
    return {
        "message": "Bulk student registry uploader complete",
        "created_count": len(created_students),
        "skipped_count": len(skipped_students),
        "created_students": created_students,
        "skipped_students": skipped_students
    }
