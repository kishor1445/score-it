import logging
from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import settings

logger = logging.getLogger(__name__)

class Database:
    client: AsyncIOMotorClient = None
    db = None

db_instance = Database()

async def connect_to_mongo():
    logger.info("Connecting to MongoDB...")
    try:
        db_instance.client = AsyncIOMotorClient(settings.MONGODB_URL)
        db_instance.db = db_instance.client[settings.DB_NAME]
        # Quick ping check to verify connection
        await db_instance.client.admin.command('ping')
        logger.info("Successfully connected to MongoDB!")
        
        # Seed default admin if none exists
        admin_count = await db_instance.db.users.count_documents({"role": "admin"})
        if admin_count == 0:
            from app.core.security import get_password_hash
            from datetime import datetime, timezone
            default_admin = {
                "email": "admin@scoreit.com",
                "password_hash": get_password_hash("admin123"),
                "role": "admin",
                "is_temp_password": True,
                "is_active": True,
                "name": "Score It Super Admin",
                "created_at": datetime.now(timezone.utc)
            }
            await db_instance.db.users.insert_one(default_admin)
            logger.info("Seeded default super-admin user (admin@scoreit.com / admin123)")
    except Exception as e:
        logger.error(f"Error connecting to MongoDB: {e}")
        raise e

async def close_mongo_connection():
    logger.info("Closing MongoDB connection...")
    if db_instance.client:
        db_instance.client.close()
    logger.info("MongoDB connection closed.")

def get_database():
    if db_instance.db is None:
        raise RuntimeError("Database connection not initialized.")
    return db_instance.db
