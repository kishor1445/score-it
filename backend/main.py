import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import connect_to_mongo, close_mongo_connection
from app.api.endpoints import auth, admin, exams, devices, submissions, staff
import logging

# Configure Logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler()]
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Score It API",
    description="Agentic AI Examination and Proctoring Core API",
    version="1.0.0"
)

# CORS Middleware Configuration
# Since Tauri resides on a custom localhost/custom protocol on Windows (tauri://localhost), 
# and Next.js runs on a local port (http://localhost:3000), we configure permissive CORS rules.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict to tauri://localhost and nextjs domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Lifespan events
@app.on_event("startup")
async def startup_db_client():
    await connect_to_mongo()

@app.on_event("shutdown")
async def shutdown_db_client():
    await close_mongo_connection()

# Register API Routers
app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(admin.router, prefix="/api/admin", tags=["Super-Admin operations"])
app.include_router(exams.router, prefix="/api/exams", tags=["Examinations"])
app.include_router(devices.router, prefix="/api/devices", tags=["Proctored Devices"])
app.include_router(submissions.router, prefix="/api/submissions", tags=["Student Submissions"])
app.include_router(staff.router, prefix="/api/staff", tags=["Staff Operations"])

# Placeholder routers for subsequent phases (to ensure application starts)
from fastapi import APIRouter
placeholder_router = APIRouter()

@placeholder_router.get("/status")
async def status_check():
    return {"status": "online", "service": "Score It Core Engine"}

app.include_router(placeholder_router, prefix="/api", tags=["General"])

@app.get("/")
async def root():
    return {
        "message": "Welcome to the Score It Agentic AI Proctoring API!",
        "docs_url": "/docs"
    }

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
