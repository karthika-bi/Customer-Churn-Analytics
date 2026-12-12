
import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, URL, text

BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from project root
ENV_FILE = BASE_DIR / ".env"
load_dotenv(ENV_FILE, override=True)

# Read database settings
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_NAME = os.getenv("DB_NAME")

# Check required settings without displaying the password
if not DB_USER or not DB_PASSWORD or not DB_NAME:
    raise ValueError(
        "Database configuration missing. Check your .env file."
    )

database_url = URL.create(
    drivername="mysql+pymysql",
    username=DB_USER,
    password=DB_PASSWORD,
    host=DB_HOST,
    port=DB_PORT,
    database=DB_NAME
)

engine = create_engine(
    database_url,
    pool_pre_ping=True
)


def test_connection():
    with engine.connect() as connection:
        result = connection.execute(text("SELECT DATABASE()"))
        print("Connected to:", result.scalar())
