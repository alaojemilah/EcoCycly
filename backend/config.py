import os
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY")
SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY")

if not all([SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY]):
    raise ValueError("Missing Supabase environment variables.")

supabase_admin = create_client(
    SUPABASE_URL,
    SUPABASE_SECRET_KEY
)

supabase_public = create_client(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
)