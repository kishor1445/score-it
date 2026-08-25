from fastapi import APIRouter, Depends, HTTPException, status
from app.core.database import get_database
from app.api.deps import get_current_user, RoleChecker
from app.models.schemas import UserRole, SubmissionCreate, SubmissionResponse, SubmissionStatus
from bson import ObjectId
from datetime import datetime, timezone, timedelta
from typing import List, Optional

router = APIRouter()
staff_checker = RoleChecker([UserRole.STAFF])
student_checker = RoleChecker([UserRole.STUDENT])
common_checker = RoleChecker([UserRole.STAFF, UserRole.STUDENT])

@router.post("", response_model=SubmissionResponse, status_code=status.HTTP_201_CREATED)
async def submit_exam(data: SubmissionCreate, current_user: dict = Depends(student_checker)):
    import asyncio
    from app.services.agentic import evaluate_descriptive_answer
    
    db = get_database()
    
    # Check if student already submitted this exam
    existing = await db.submissions.find_one({
        "exam_id": ObjectId(data.exam_id),
        "student_id": current_user["_id"]
    })
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already submitted this examination"
        )
        
    # Get exam to calculate score (and automatically grade MCQs)
    exam = await db.exams.find_one({"_id": ObjectId(data.exam_id)})
    if not exam:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exam context not found"
        )
        
    # Build answers mapping
    student_answers = {ans.question_id: ans.student_answer for ans in data.answers}
    
    max_score = 0.0
    questions_to_grade = []
    
    # Process exam sections and prepare parameters
    for section in exam.get("sections", []):
        sec_type = section["type"]
        sec_marks = section["marks_per_question"]
        
        for q in section["questions"]:
            q_id = q["question_id"]
            max_score += sec_marks
            
            student_ans = student_answers.get(q_id, "")
            correct_ans = q["correct_answer"]
            q_text = q["text"]
            
            questions_to_grade.append({
                "type": sec_type,
                "marks": sec_marks,
                "question_id": q_id,
                "student_answer": student_ans,
                "correct_answer": correct_ans,
                "text": q_text
            })
            
    # Gather descriptive question grading tasks
    ai_evaluation_results = {}
    descriptive_tasks = []
    descriptive_q_ids = []
    
    for item in questions_to_grade:
        if item["type"] != "mcq":
            descriptive_q_ids.append(item["question_id"])
            descriptive_tasks.append(
                evaluate_descriptive_answer(
                    question=item["text"],
                    student_answer=item["student_answer"],
                    correct_answer=item["correct_answer"],
                    marks_per_question=item["marks"]
                )
            )
            
    # Run all Descriptive AI evaluations concurrently
    if descriptive_tasks:
        results = await asyncio.gather(*descriptive_tasks)
        for q_id, res in zip(descriptive_q_ids, results):
            ai_evaluation_results[q_id] = res
            
    # Compile breakdown and calculate total score
    total_score = 0.0
    breakdown = []
    
    for item in questions_to_grade:
        q_id = item["question_id"]
        sec_type = item["type"]
        sec_marks = item["marks"]
        student_ans = item["student_answer"]
        correct_ans = item["correct_answer"]
        
        score = 0.0
        feedback = ""
        confidence = 1.0
        
        if sec_type == "mcq":
            if student_ans.strip().upper() == correct_ans.strip().upper():
                score = sec_marks
                feedback = "Correct option selected."
            else:
                feedback = f"Incorrect option. The correct answer was: {correct_ans}."
        else:
            ai_res = ai_evaluation_results.get(q_id, {
                "score": 0.0,
                "agent_feedback": "System Error: Grading failed.",
                "confidence_level": 0.0
            })
            score = ai_res["score"]
            feedback = ai_res["agent_feedback"]
            confidence = ai_res["confidence_level"]
            
        total_score += score
        breakdown.append({
            "question_id": q_id,
            "score": score,
            "agent_feedback": feedback,
            "confidence_level": confidence
        })
        
    submission_doc = {
        "exam_id": ObjectId(data.exam_id),
        "student_id": current_user["_id"],
        "device_mac": "00:50:56:C0:00:08", # Physical MAC simulated
        "answers": [a.model_dump() for a in data.answers],
        "started_at": datetime.now(timezone.utc) - timedelta(minutes=45), # Simulated exam window
        "submitted_at": datetime.now(timezone.utc),
        "status": SubmissionStatus.GRADED.value,
        "scores": {
            "total_score": total_score,
            "max_score": max_score,
            "breakdown": breakdown
        }
    }
    
    result = await db.submissions.insert_one(submission_doc)
    submission_doc["_id"] = result.inserted_id
    
    # Convert ObjectIds to strings
    submission_doc["_id"] = str(submission_doc["_id"])
    submission_doc["exam_id"] = str(submission_doc["exam_id"])
    submission_doc["student_id"] = str(submission_doc["student_id"])
    return submission_doc

@router.get("/my", response_model=List[SubmissionResponse])
async def get_my_submissions(current_user: dict = Depends(student_checker)):
    db = get_database()
    cursor = db.submissions.find({"student_id": current_user["_id"]})
    submissions = await cursor.to_list(length=100)
    for s in submissions:
        s["_id"] = str(s["_id"])
        s["exam_id"] = str(s["exam_id"])
        s["student_id"] = str(s["student_id"])
    return submissions

@router.get("/exam/{exam_id}", response_model=List[SubmissionResponse])
async def get_exam_submissions(exam_id: str, current_user: dict = Depends(staff_checker)):
    db = get_database()
    
    # Verify exam exists and belongs to this creator/university
    exam = await db.exams.find_one({"_id": ObjectId(exam_id), "creator_id": current_user["_id"]})
    if not exam:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exam context not found"
        )
        
    cursor = db.submissions.find({"exam_id": ObjectId(exam_id)})
    submissions = await cursor.to_list(length=100)
    
    # Fetch student profiles to append emails/names
    cursor_users = db.users.find({"role": UserRole.STUDENT.value})
    students = await cursor_users.to_list(length=1000)
    student_map = {str(s["_id"]): s for s in students}
    
    formatted = []
    for s in submissions:
        s_id = str(s["student_id"])
        student_info = student_map.get(s_id, {})
        
        s_copy = dict(s)
        s_copy["_id"] = str(s["_id"])
        s_copy["exam_id"] = str(s["exam_id"])
        s_copy["student_id"] = str(s["student_id"])
        # Append virtual identifier for display in staff review panel
        s_copy["device_mac"] = f"{student_info.get('name', 'Student')} ({student_info.get('email', 'Unregistered')})"
        formatted.append(s_copy)
        
    return formatted

@router.post("/{submission_id}/override", status_code=status.HTTP_200_OK)
async def manual_grade_override(
    submission_id: str,
    question_id: str,
    override_score: float,
    current_user: dict = Depends(staff_checker)
):
    db = get_database()
    
    # Fetch submission
    submission = await db.submissions.find_one({"_id": ObjectId(submission_id)})
    if not submission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student submission record not found"
        )
        
    scores = submission.get("scores", {})
    breakdown = scores.get("breakdown", [])
    
    updated_breakdown = []
    score_diff = 0.0
    
    for item in breakdown:
        if item["question_id"] == question_id:
            score_diff = override_score - item["score"]
            item_copy = dict(item)
            item_copy["score"] = override_score
            item_copy["agent_feedback"] = f"Manual override by Professor {current_user['name']} on {datetime.now(timezone.utc).strftime('%Y-%m-%d')} (Previous: {item['score']})."
            updated_breakdown.append(item_copy)
        else:
            updated_breakdown.append(item)
            
    new_total = scores.get("total_score", 0.0) + score_diff
    
    await db.submissions.update_one(
        {"_id": ObjectId(submission_id)},
        {
            "$set": {
                "scores.total_score": new_total,
                "scores.breakdown": updated_breakdown
            }
        }
    )
    return {"message": "Grade successfully updated. Student report refreshed."}
