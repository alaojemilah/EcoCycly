
import os
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

WITHDRAWALS_SUPABASE_URL = os.getenv("WITHDRAWALS_SUPABASE_URL")
WITHDRAWALS_SUPABASE_SECRET_KEY = os.getenv(
    "WITHDRAWALS_SUPABASE_SECRET_KEY"
)

if not WITHDRAWALS_SUPABASE_URL or not WITHDRAWALS_SUPABASE_SECRET_KEY:
    raise ValueError(
        "Missing withdrawal database environment variables."
    )

withdrawals_supabase = create_client(
    WITHDRAWALS_SUPABASE_URL,
    WITHDRAWALS_SUPABASE_SECRET_KEY
)
