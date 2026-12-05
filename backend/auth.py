
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr, Field
from config import supabase_admin
from supabase import create_client
from config import (
    supabase_admin,
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8)
    phone: str | None = None


@router.post("/register", status_code=201)
def register_user(data: RegisterRequest):
    auth_user_id = None

    try:
        # Create the Supabase authentication account
        response = supabase_admin.auth.admin.create_user({
            "email": str(data.email),
            "password": data.password,
            "email_confirm": True
        })

        if response.user is None:
            raise Exception("Could not create authentication account.")

        auth_user_id = str(response.user.id)

        # Create the resident profile
        profile = {
            "user_id": auth_user_id,
            "full_name": data.full_name.strip(),
            "email": str(data.email),
            "phone": data.phone,
            "role": "user",
            "is_active": True
        }

        supabase_admin.table("users").insert(profile).execute()

        return {
            "message": "Account created successfully.",
            "user_id": auth_user_id
        }

    except Exception:
        # Roll back the authentication account if profile creation fails
        if auth_user_id:
            try:
                supabase_admin.auth.admin.delete_user(auth_user_id)
            except Exception:
                pass

        raise HTTPException(
            status_code=400,
            detail="Registration failed. Check your details or try another email."
        )



class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


@router.post("/login")
def login_user(data: LoginRequest):

    # Create a separate authentication client for this login
    auth_client = create_client(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY
    )

    # Verify email and password
    try:
        response = auth_client.auth.sign_in_with_password({
            "email": str(data.email),
            "password": data.password
        })
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )

    if response.user is None or response.session is None:
        raise HTTPException(
            status_code=401,
            detail="Login failed."
        )

    # Retrieve the user's profile from our database
    try:
        profile_response = (
            supabase_admin.table("users")
            .select(
                "user_id, full_name, email, phone, role, is_active"
            )
            .eq("user_id", str(response.user.id))
            .single()
            .execute()
        )

        profile = profile_response.data

    except Exception:
        raise HTTPException(
            status_code=403,
            detail="User profile not found."
        )

    # Check whether the account is active
    if not profile or not profile["is_active"]:
        raise HTTPException(
            status_code=403,
            detail="Your account is inactive. Contact an administrator."
        )

    # Return authenticated user information
    return {
        "message": "Login successful.",
        "access_token": response.session.access_token,
        "refresh_token": response.session.refresh_token,
        "token_type": "bearer",
        "user": profile
    }
