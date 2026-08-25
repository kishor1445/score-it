from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from app.core.database import get_database
from app.api.deps import RoleChecker
from app.models.schemas import UserRole, UniversityCreate, UniversityResponse, StaffCSVCreate
from app.core.security import get_password_hash
from bson import ObjectId
from datetime import datetime, timezone
import csv
import io
import secrets
import string
from typing import List

router = APIRouter()
admin_checker = RoleChecker([UserRole.ADMIN])

# Helper to generate a random 10-character temp password
def generate_temp_password() -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(10))

@router.post("/universities", response_model=UniversityResponse, status_code=status.HTTP_201_CREATED)
async def create_university(data: UniversityCreate, current_user: dict = Depends(admin_checker)):
    db = get_database()
    
    # Check if domain or name already exists
    existing = await db.universities.find_one({"$or": [{"name": data.name}, {"domain": data.domain}]})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="University with this name or domain already exists"
        )
    
    university_doc = {
        "name": data.name,
        "domain": data.domain,
        "is_active": True,
        "created_at": datetime.now(timezone.utc)
    }
    
    result = await db.universities.insert_one(university_doc)
    university_doc["_id"] = result.inserted_id
    return university_doc

@router.get("/universities", response_model=List[UniversityResponse])
async def list_universities(current_user: dict = Depends(admin_checker)):
    db = get_database()
    cursor = db.universities.find()
    universities = await cursor.to_list(length=100)
    for u in universities:
        u["_id"] = str(u["_id"])
    return universities

@router.post("/universities/{university_id}/toggle-active", status_code=status.HTTP_200_OK)
async def toggle_university_active(university_id: str, current_user: dict = Depends(admin_checker)):
    db = get_database()
    
    university = await db.universities.find_one({"_id": ObjectId(university_id)})
    if not university:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="University tenant not found"
        )
        
    new_status = not university.get("is_active", True)
    await db.universities.update_one(
        {"_id": ObjectId(university_id)},
        {"$set": {"is_active": new_status}}
    )
    return {"message": f"University tenant status toggled to: {'active' if new_status else 'disabled'}", "is_active": new_status}

@router.post("/universities/{university_id}/staff", status_code=status.HTTP_201_CREATED)
async def create_single_staff(
    university_id: str,
    data: StaffCSVCreate,
    current_user: dict = Depends(admin_checker)
):
    db = get_database()
    
    # Verify university exists
    university = await db.universities.find_one({"_id": ObjectId(university_id)})
    if not university:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="University not found"
        )
        
    email = data.email.strip().lower()
    name = data.name.strip()
    
    # Check if user already exists
    existing_user = await db.users.find_one({"email": email})
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User already exists"
        )
        
    temp_password = generate_temp_password()
    pwd_hash = get_password_hash(temp_password)
    
    # DEV ONLY: print password to console
    print(f"\n[DEV ONLY] Generated password for single staff account ({email}): {temp_password}\n")
    
    staff_doc = {
        "email": email,
        "name": name,
        "password_hash": pwd_hash,
        "role": UserRole.STAFF.value,
        "is_temp_password": True,
        "is_active": True,
        "university_id": ObjectId(university_id),
        "departments": data.departments,
        "assigned_classes": data.assigned_classes or [],
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.users.insert_one(staff_doc)
    return {
        "message": "Staff account provisioned successfully",
        "staff": {
            "name": name,
            "email": email,
            "temp_password": temp_password,
            "departments": data.departments
        }
    }

@router.get("/universities/{university_id}/staff", status_code=status.HTTP_200_OK)
async def get_university_staff(university_id: str, current_user: dict = Depends(admin_checker)):
    db = get_database()
    
    # Verify university exists
    university = await db.universities.find_one({"_id": ObjectId(university_id)})
    if not university:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="University tenant not found"
        )
        
    cursor = db.users.find({
        "university_id": ObjectId(university_id),
        "role": UserRole.STAFF.value
    })
    staff_members = await cursor.to_list(length=100)
    
    formatted = []
    for s in staff_members:
        formatted.append({
            "id": str(s["_id"]),
            "email": s["email"],
            "name": s["name"],
            "role": s["role"],
            "is_temp_password": s["is_temp_password"],
            "is_active": s.get("is_active", True),
            "departments": s.get("departments", []),
            "assigned_classes": s.get("assigned_classes", []),
            "created_at": s["created_at"]
        })
    return formatted

@router.post("/staff/{staff_id}/toggle-active", status_code=status.HTTP_200_OK)
async def toggle_staff_active(staff_id: str, current_user: dict = Depends(admin_checker)):
    db = get_database()
    
    staff = await db.users.find_one({"_id": ObjectId(staff_id), "role": UserRole.STAFF.value})
    if not staff:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Staff account not found"
        )
        
    new_status = not staff.get("is_active", True)
    await db.users.update_one(
        {"_id": ObjectId(staff_id)},
        {"$set": {"is_active": new_status}}
    )
    return {"message": f"Staff account status toggled to: {'active' if new_status else 'disabled'}", "is_active": new_status}

@router.delete("/staff/{staff_id}", status_code=status.HTTP_200_OK)
async def delete_staff(staff_id: str, current_user: dict = Depends(admin_checker)):
    db = get_database()
    
    result = await db.users.delete_one({"_id": ObjectId(staff_id), "role": UserRole.STAFF.value})
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Staff account not found"
        )
    return {"message": "Staff account successfully removed from tenant system"}

@router.post("/universities/{university_id}/staff/upload", status_code=status.HTTP_201_CREATED)
async def upload_staff_csv(
    university_id: str,
    file: UploadFile = File(...),
    current_user: dict = Depends(admin_checker)
):
    db = get_database()
    
    # Verify university exists
    university = await db.universities.find_one({"_id": ObjectId(university_id)})
    if not university:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="University not found"
        )
        
    # Read and parse CSV
    content = await file.read()
    try:
        csv_file = io.StringIO(content.decode("utf-8"))
        reader = csv.DictReader(csv_file)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to parse CSV file. Ensure it is encoded in UTF-8."
        )
    
    created_staff = []
    skipped_staff = []
    
    for row in reader:
        # Check required columns
        email = row.get("email")
        name = row.get("name")
        deps_str = row.get("departments", "")
        classes_str = row.get("classes", "") or row.get("assigned_classes", "")
        
        if not email or not name:
            skipped_staff.append({"row": row, "reason": "Missing email or name"})
            continue
            
        email = email.strip().lower()
        name = name.strip()
        
        # Parse departments & classes: split by semicolon
        departments = [d.strip() for d in deps_str.split(";") if d.strip()]
        classes = [c.strip() for c in classes_str.split(";") if c.strip()]
        
        # Check if user already exists
        existing_user = await db.users.find_one({"email": email})
        if existing_user:
            skipped_staff.append({"email": email, "reason": "User already exists"})
            continue
            
        temp_password = generate_temp_password()
        pwd_hash = get_password_hash(temp_password)
        
        # DEV ONLY: print password to console
        print(f"\n[DEV ONLY] Generated password for CSV uploaded staff account ({email}): {temp_password}\n")
        
        staff_doc = {
            "email": email,
            "name": name,
            "password_hash": pwd_hash,
            "role": UserRole.STAFF.value,
            "is_temp_password": True,
            "is_active": True,
            "university_id": ObjectId(university_id),
            "departments": departments,
            "assigned_classes": classes,
            "created_at": datetime.now(timezone.utc)
        }
        
        await db.users.insert_one(staff_doc)
        created_staff.append({
            "name": name,
            "email": email,
            "temp_password": temp_password,
            "departments": departments,
            "assigned_classes": classes
        })
        
    return {
        "message": f"Bulk upload completed for university: {university['name']}",
        "created_count": len(created_staff),
        "skipped_count": len(skipped_staff),
        "created_users": created_staff,
        "skipped_users": skipped_staff
    }
