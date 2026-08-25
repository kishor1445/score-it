from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from app.core.security import verify_password, get_password_hash, create_access_token
from app.core.database import get_database
from app.api.deps import get_current_user
from app.models.schemas import UserLogin, UserResponse, PasswordChange
from bson import ObjectId
from datetime import datetime, timezone

router = APIRouter()

@router.post("/login")
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    db = get_database()
    user = await db.users.find_one({"email": form_data.username})
    if not user or not verify_password(form_data.password, user.get("password_hash")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
        
    # Check if user is active
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been disabled. Please contact support."
        )
        
    # Check if university is active
    uni_id = user.get("university_id")
    if uni_id:
        uni = await db.universities.find_one({"_id": ObjectId(uni_id)})
        if uni and not uni.get("is_active", True):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This institution's license has been suspended."
            )
    
    # Generate JWT
    access_token = create_access_token(subject=str(user["_id"]), role=user["role"])
    
    # Convert MongoDB _id to str for standard JSON output
    user_id = str(user["_id"])
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "email": user["email"],
            "name": user["name"],
            "role": user["role"],
            "is_temp_password": user["is_temp_password"],
            "university_id": str(user.get("university_id")) if user.get("university_id") else None,
            "assigned_classes": user.get("assigned_classes"),
            "class_role": user.get("class_role")
        }
    }

@router.post("/change-password")
async def change_password(data: PasswordChange, current_user: dict = Depends(get_current_user)):
    if not verify_password(data.old_password, current_user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect old password"
        )
    
    db = get_database()
    new_hash = get_password_hash(data.new_password)
    
    await db.users.update_one(
        {"_id": current_user["_id"]},
        {
            "$set": {
                "password_hash": new_hash,
                "is_temp_password": False
            }
        }
    )
    return {"message": "Password updated successfully"}

@router.get("/me")
async def read_users_me(current_user: dict = Depends(get_current_user)):
    # Convert ObjectId to string for JSON serialization
    current_user["_id"] = str(current_user["_id"])
    if current_user.get("university_id"):
        current_user["university_id"] = str(current_user["university_id"])
    
    # Return user details
    return {
        "id": current_user["_id"],
        "email": current_user["email"],
        "name": current_user["name"],
        "role": current_user["role"],
        "is_temp_password": current_user["is_temp_password"],
        "is_active": current_user.get("is_active", True),
        "university_id": current_user.get("university_id"),
        "departments": current_user.get("departments", []),
        "assigned_classes": current_user.get("assigned_classes"),
        "class_role": current_user.get("class_role"),
        "created_at": current_user["created_at"]
    }
