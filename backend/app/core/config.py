from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    MONGODB_URL: str = "mongodb://localhost:27017"
    DB_NAME: str = "score_it"
    JWT_SECRET: str = "super_secret_secure_key_score_it_ai_proctoring_system_2026"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 180
    OPENROUTER_API_KEY: str = ""
    OFFICIAL_APP_HASH: str = "mock_hash_for_testing"
    BYPASS_APP_HASH_CHECK: bool = True

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

settings = Settings()
