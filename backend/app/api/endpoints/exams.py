from fastapi import APIRouter, Depends, HTTPException, status
from app.core.database import get_database
from app.api.deps import get_current_user, RoleChecker
from app.models.schemas import UserRole, ExamCreate, ExamResponse, ExamStatus
from bson import ObjectId
from datetime import datetime, timezone, timedelta
from typing import List, Optional

router = APIRouter()
staff_checker = RoleChecker([UserRole.STAFF])
common_checker = RoleChecker([UserRole.STAFF, UserRole.STUDENT])

@router.post("", response_model=ExamResponse, status_code=status.HTTP_201_CREATED)
async def create_exam(data: ExamCreate, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    university_id = current_user.get("university_id")
    if not university_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Staff member not bound to a university tenant"
        )
        
    # Verify class assignment
    assigned_classes = current_user.get("assigned_classes") or []
    if data.target_class not in assigned_classes:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access Denied: You are not assigned to teach target class '{data.target_class}'."
        )
        
    # Verify department scope
    departments = current_user.get("departments") or []
    if data.department not in departments:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access Denied: You are not registered to teach in department '{data.department}'."
        )

    exam_doc = data.model_dump()
    exam_doc["university_id"] = university_id
    exam_doc["creator_id"] = current_user["_id"]
    exam_doc["status"] = ExamStatus.DRAFT.value
    
    result = await db.exams.insert_one(exam_doc)
    exam_doc["_id"] = result.inserted_id
    return exam_doc

@router.get("", response_model=List[ExamResponse])
async def list_exams(current_user: dict = Depends(common_checker)):
    db = get_database()
    role = current_user.get("role")
    
    if role == UserRole.STAFF.value:
        # Staff: List exams they created
        cursor = db.exams.find({"creator_id": current_user["_id"]})
        exams = await cursor.to_list(length=100)
        return exams
    else:
        # Student: List exams scoped to their university and class role
        university_id = current_user.get("university_id")
        class_role = current_user.get("class_role")
        
        if not university_id or not class_role:
            return []
            
        # Students should not see draft exams! Only published/active/completed
        cursor = db.exams.find({
            "university_id": university_id,
            "status": {"$ne": ExamStatus.DRAFT.value}
        })
        exams = await cursor.to_list(length=100)
        return exams

@router.post("/{exam_id}/publish", status_code=status.HTTP_200_OK)
async def publish_exam(exam_id: str, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    exam = await db.exams.find_one({"_id": ObjectId(exam_id), "creator_id": current_user["_id"]})
    if not exam:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exam not found or you do not have permission to publish it"
        )
        
    await db.exams.update_one(
        {"_id": ObjectId(exam_id)},
        {"$set": {"status": ExamStatus.PUBLISHED.value}}
    )
    return {"message": "Exam successfully published to student catalog"}

@router.post("/{exam_id}/activate", status_code=status.HTTP_200_OK)
async def activate_exam(exam_id: str, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    exam = await db.exams.find_one({"_id": ObjectId(exam_id), "creator_id": current_user["_id"]})
    if not exam:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exam not found"
        )
        
    await db.exams.update_one(
        {"_id": ObjectId(exam_id)},
        {"$set": {"status": ExamStatus.ACTIVE.value}}
    )
    return {"message": "Exam successfully activated. Students can now start taking the test!"}

# --- AI QUESTION GENERATOR ---
@router.post("/generate", status_code=status.HTTP_200_OK)
async def simulate_ai_generation(
    section_title: str,
    question_type: str,
    count: int,
    marks: float,
    current_user: dict = Depends(staff_checker)
):
    from app.services.agentic import generate_questions
    
    # Generate questions using OpenRouter LLM
    result = await generate_questions(
        topic=section_title,
        question_type=question_type,
        count=count,
        marks=marks
    )
    
    return {
        "section_id": f"sec_{int(datetime.now(timezone.utc).timestamp())}",
        "title": section_title,
        "type": question_type,
        "marks_per_question": marks,
        "questions": result["questions"]
    }
