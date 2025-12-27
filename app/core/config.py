from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "HomeVault"
    env: str = "dev"
    secret_key: str
    access_token_expire_minutes: int = 60
    database_url: str
    redis_url: str
    storage_root: str = "./storage"
    max_login_attempts: int = 5
    lockout_minutes: int = 15
    admin_username: str = "admin"
    admin_password: str = "admin"

    class Config:
        env_file = ".env"


settings = Settings()
