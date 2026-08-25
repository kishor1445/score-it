import os
import json
import logging
from typing import Dict, Any, List

from app.core.config import settings
from langchain_openai import ChatOpenAI
from deepagents import create_deep_agent
from deepagents.middleware import AsyncSubAgentMiddleware

logger = logging.getLogger(__name__)

# --- LLM SETUP ---

def get_llm():
    if not settings.OPENROUTER_API_KEY:
        logger.error("[AGENTIC] OPENROUTER_API_KEY is not set.")
        raise ValueError("Missing OpenRouter API Key configuration.")
    
    return ChatOpenAI(
        model="google/gemini-2.5-flash",
        api_key=settings.OPENROUTER_API_KEY,
        base_url="https://openrouter.ai/api/v1",
        default_headers={
            "HTTP-Referer": "https://score-it.ai",
            "X-Title": "Score It Secure Proctoring Console"
        },
        temperature=0.2,
        model_kwargs={"response_format": {"type": "json_object"}} 
    )

def get_tool_llm():
    if not settings.OPENROUTER_API_KEY:
        raise ValueError("Missing OpenRouter API Key configuration.")
    return ChatOpenAI(
        model="google/gemini-2.5-flash",
        api_key=settings.OPENROUTER_API_KEY,
        base_url="https://openrouter.ai/api/v1",
        default_headers={
            "HTTP-Referer": "https://score-it.ai",
            "X-Title": "Score It Secure Proctoring Console"
        },
        temperature=0.2
    )

def parse_json_content(content: str) -> Dict[str, Any]:
    content_str = content.strip()
    if content_str.startswith("```json"):
        content_str = content_str[7:]
    if content_str.endswith("```"):
        content_str = content_str[:-3]
    content_str = content_str.strip()
    try:
        return json.loads(content_str)
    except json.JSONDecodeError as e:
        logger.error(f"[AGENTIC] Failed to decode JSON from content: {content_str}. Error: {e}")
        raise e

# --- DESCRIPTIVE EVALUATION ---

async def evaluate_descriptive_answer(
    question: str,
    student_answer: str,
    correct_answer: str,
    marks_per_question: float
) -> Dict[str, Any]:
    """Evaluates a descriptive or short-answer response using deepagents sub-agents workflow."""
    
    llm = get_tool_llm()
    supervisor_llm = get_llm() # forces json output
    
    grader_subagent = {
        "name": "grader",
        "description": "Rigorous university professor and grading subject matter expert. Use this to evaluate the student answer.",
        "system_prompt": (
            "You are the Grader Agent, a rigorous university professor and grading subject matter expert.\n"
            "Your task is to grade the student's answer against the reference correct answer/rubric.\n"
            "Be fair but rigorous. Check for conceptual understanding, keyword matches, and accuracy.\n"
            "Output the score assigned and a concise academic justification."
        ),
        "model": llm
    }
    
    reviewer_subagent = {
        "name": "reviewer",
        "description": "Independent academic auditor. Use this to verify the grader's assessment.",
        "system_prompt": (
            "You are the Reviewer Agent, an independent academic auditor.\n"
            "Your task is to inspect the student's answer, reference standard, and the Grader's score and feedback.\n"
            "Verify if the Grader overlooked anything (e.g. conceptual synonyms or alternative explanations).\n"
            "Check if the score is fair, too harsh, or too lenient.\n"
            "Provide your peer review audit."
        ),
        "model": llm
    }
    
    refiner_subagent = {
        "name": "refiner",
        "description": "Consensus Refiner Agent. Use this to synthesize final score and critique.",
        "system_prompt": (
            "You are the Consensus Refiner Agent, the head of the academic examination board.\n"
            "Review the initial Grader's score & feedback, and the Reviewer's check.\n"
            "Synthesize their inputs to form the absolute fairest final score and consolidated critique formatted in beautifully structured Markdown.\n"
            "Determine a confidence level (0.0 to 1.0) indicating how clear-cut this evaluation is."
        ),
        "model": llm
    }
    
    supervisor_agent = create_deep_agent(
        model=supervisor_llm,
        middleware=[
            AsyncSubAgentMiddleware(
                subagents=[grader_subagent, reviewer_subagent, refiner_subagent]
            )
        ],
        system_prompt=(
            "You are the Examination Supervisor.\n"
            "Orchestrate a 3-stage evaluation of a student's answer by calling the sub-agents sequentially:\n"
            "1. grader\n2. reviewer\n3. refiner\n"
            "After gathering all insights, you MUST output a JSON object with exactly these three fields:\n"
            "- 'final_score': a float (0.0 to max marks)\n"
            "- 'final_feedback': a string containing the beautiful Markdown report from the refiner\n"
            "- 'confidence': a float (0.0 to 1.0)\n"
            "Ensure your output is strictly valid JSON."
        )
    )
    
    user_prompt = (
        f"Question: {question}\n"
        f"Correct Answer / Rubric: {correct_answer}\n"
        f"Student Answer: {student_answer}\n"
        f"Max Marks: {marks_per_question}\n\n"
        f"Please execute the 3-stage evaluation pipeline."
    )
    
    try:
        result = await supervisor_agent.ainvoke({"messages": [("user", user_prompt)]})
        content = result["messages"][-1].content
        parsed = parse_json_content(content)
        
        score = min(float(parsed.get("final_score", 0.0)), marks_per_question)
        score = max(score, 0.0)
        confidence = max(0.0, min(float(parsed.get("confidence", 0.9)), 1.0))
        
        return {
            "score": score,
            "agent_feedback": parsed.get("final_feedback", ""),
            "confidence_level": confidence
        }
    except Exception as e:
        logger.error(f"[AGENTIC] deepagents execution failed: {e}")
        return {
            "score": 0.0,
            "agent_feedback": f"System Error: Descriptive evaluation pipeline failed. Exception: {e}",
            "confidence_level": 0.0
        }

# --- DYNAMIC QUESTION GENERATION ---

async def generate_questions(
    topic: str,
    question_type: str,
    count: int,
    marks: float
) -> Dict[str, Any]:
    """Generates unique examination questions using structured ChatOpenAI."""
    
    llm = get_llm() # json forced
    
    system_prompt = (
        "You are an expert AI curriculum designer and university professor.\n"
        "Your task is to generate unique, rigorous, high-fidelity exam questions matching the request criteria.\n"
        "You must output a JSON object containing a list of questions under the key 'questions'.\n"
        "Each question object MUST strictly match the following JSON schema:\n"
        "{\n"
        "  'question_id': 'unique string identifier (e.g. q_1, q_2)',\n"
        "  'text': 'The main question prompt/text',\n"
        "  'options': ['option A text', 'option B text', 'option C text', 'option D text'] (Only for MCQ, null/empty otherwise),\n"
        "  'correct_answer': 'For MCQ, the correct option letter (A, B, C, or D). For descriptive, a comprehensive grading rubric/reference answer.',\n"
        "  'variants': ['Alternative phrasing Variant A', 'Alternative phrasing Variant B'] (Must have exactly two high-quality variants)\n"
        "}\n"
        "Ensure your output is strictly valid JSON."
    )
    
    user_prompt = (
        f"Topic / Subject Description: {topic}\n"
        f"Question Type: {question_type}\n"
        f"Quantity requested: {count}\n"
        f"Marks assigned per question: {marks}\n\n"
        f"Generate exactly {count} distinct questions."
    )
    
    try:
        response = await llm.ainvoke([("system", system_prompt), ("user", user_prompt)])
        parsed = parse_json_content(response.content)
        
        raw_questions = parsed.get("questions", [])
        formatted_questions = []
        
        for idx, q in enumerate(raw_questions):
            q_id = q.get("question_id") or f"q_{idx+1}"
            text = q.get("text") or f"Describe key concepts related to {topic}."
            options = q.get("options")
            correct = q.get("correct_answer") or "Rubric pending."
            variants = q.get("variants") or []
            
            if question_type != "mcq":
                options = None
                
            if not isinstance(variants, list):
                variants = []
            if len(variants) < 2:
                variants = [f"{text} (Variant A)", f"{text} (Variant B)"]
            else:
                variants = variants[:2]
                
            formatted_questions.append({
                "question_id": q_id,
                "text": text,
                "options": options,
                "correct_answer": correct,
                "variants": variants
            })
            
        return {"questions": formatted_questions}
    except Exception as e:
        logger.error(f"[AGENTIC] AI question generation failed: {e}")
        
        # High-fidelity mock fallback questions
        fallback = []
        for i in range(1, count + 1):
            if question_type == "mcq":
                fallback.append({
                    "question_id": f"q_mcq_{i}",
                    "text": f"Evaluate the fundamental core principles of {topic} in enterprise systems? (Q{i})",
                    "options": [
                        "A. Standardized abstraction layers and parallelized processing execution",
                        "B. Monolithic sequential synchronization without isolation",
                        "C. Ad-hoc state changes without thread safety structures",
                        "D. Localized file storage without data structures"
                    ],
                    "correct_answer": "A",
                    "variants": [
                        f"Which principle governs scalable modular design in {topic}? (Variant {i}A)",
                        f"How does concurrent parallelization benefit {topic} system execution? (Variant {i}B)"
                    ]
                })
            else:
                fallback.append({
                    "question_id": f"q_desc_{i}",
                    "text": f"Perform a comprehensive analysis of the architectural design tradeoffs of {topic}. Focus on scalability. (Q{i})",
                    "options": None,
                    "correct_answer": f"Student should explain modular structures, concurrent thread safety, data consistency tradeoffs, and asynchronous parallel scheduling in relation to {topic}.",
                    "variants": [
                        f"Discuss the primary scalability bottlenecks and design tradeoffs of {topic} architectures. (Variant {i}A)",
                        f"Assess how modular concurrency affects data consistency in {topic} systems. (Variant {i}B)"
                    ]
                })
        return {"questions": fallback}
