from fastapi import APIRouter, Depends, HTTPException, status
from app.core.database import get_database
from app.api.deps import get_current_user, RoleChecker
from app.models.schemas import UserRole, DeviceRegister, DeviceResponse, DeviceStatus
from bson import ObjectId
from datetime import datetime, timezone
from typing import List

router = APIRouter()
staff_checker = RoleChecker([UserRole.STAFF])
student_checker = RoleChecker([UserRole.STUDENT])

@router.post("/register", response_model=DeviceResponse, status_code=status.HTTP_201_CREATED)
async def register_device(data: DeviceRegister, current_user: dict = Depends(student_checker)):
    db = get_database()
    
    # Check if this MAC address is already registered for this student
    existing = await db.devices.find_one({
        "student_id": current_user["_id"],
        "mac_address": data.mac_address
    })
    
    if existing:
        # If already registered, return existing record
        existing["_id"] = str(existing["_id"])
        return existing
        
    device_doc = {
        "student_id": current_user["_id"],
        "mac_address": data.mac_address,
        "system_info": data.system_info.model_dump(),
        "app_hash": data.app_hash,
        "status": DeviceStatus.PENDING.value,
        "approved_by": None,
        "approved_at": None
    }
    
    result = await db.devices.insert_one(device_doc)
    device_doc["_id"] = result.inserted_id
    return device_doc

@router.get("/my-status", response_model=List[DeviceResponse])
async def get_my_devices(current_user: dict = Depends(student_checker)):
    db = get_database()
    cursor = db.devices.find({"student_id": current_user["_id"]})
    devices = await cursor.to_list(length=10)
    return devices

@router.get("/pending", response_model=List[DeviceResponse])
async def get_pending_devices(current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    # Fetch students in the same university tenant
    university_id = current_user.get("university_id")
    if not university_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Staff member not bound to any university tenant"
        )
        
    # Get all student IDs for this university
    cursor = db.users.find({"university_id": university_id, "role": UserRole.STUDENT.value})
    students = await cursor.to_list(length=1000)
    student_ids = [s["_id"] for s in students]
    
    # Get all pending devices for these students
    device_cursor = db.devices.find({
        "student_id": {"$in": student_ids},
        "status": DeviceStatus.PENDING.value
    })
    devices = await device_cursor.to_list(length=100)
    
    # Attach student email/name context to responses for display
    student_map = {str(s["_id"]): s for s in students}
    formatted_devices = []
    for d in devices:
        s_id = str(d["student_id"])
        student_info = student_map.get(s_id, {})
        d_copy = dict(d)
        d_copy["_id"] = str(d["_id"])
        # Add virtual fields for convenience
        d_copy["system_info"]["hostname"] = f"{student_info.get('name', 'Student')} ({student_info.get('email', 'Unregistered')})"
        formatted_devices.append(d_copy)
        
    return formatted_devices

@router.post("/{device_id}/approve", status_code=status.HTTP_200_OK)
async def approve_device(device_id: str, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    # Verify device exists
    device = await db.devices.find_one({"_id": ObjectId(device_id)})
    if not device:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device registration request not found"
        )
        
    await db.devices.update_one(
        {"_id": ObjectId(device_id)},
        {
            "$set": {
                "status": DeviceStatus.APPROVED.value,
                "approved_by": current_user["_id"],
                "approved_at": datetime.now(timezone.utc)
            }
        }
    )
    return {"message": "Device successfully approved for proctored examinations"}

@router.post("/{device_id}/revoke", status_code=status.HTTP_200_OK)
async def revoke_device(device_id: str, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    # Verify device exists
    device = await db.devices.find_one({"_id": ObjectId(device_id)})
    if not device:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Device registration request not found"
        )
        
    await db.devices.update_one(
        {"_id": ObjectId(device_id)},
        {
            "$set": {
                "status": DeviceStatus.REVOKED.value,
                "approved_by": current_user["_id"],
                "approved_at": datetime.now(timezone.utc)
            }
        }
    )
    return {"message": "Device access credentials successfully revoked"}
