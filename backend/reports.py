
from fastapi import (
    APIRouter,
    HTTPException,
    Depends,
    UploadFile,
    File,
)
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from typing import Literal
from supabase import create_client
from uuid import uuid4

from config import (
    supabase_admin,
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
)


router = APIRouter(prefix="/reports", tags=["Waste Reports"])

security = HTTPBearer()

BUCKET_NAME = "waste-images"
MAX_FILE_SIZE = 5 * 1024 * 1024

ALLOWED_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}


class WasteReportRequest(BaseModel):
    problem_type: str = Field(min_length=2, max_length=100)
    area: str = Field(min_length=2, max_length=150)
    description: str | None = None
    latitude: float | None = None
    longitude: float | None = None


class ReportStatusRequest(BaseModel):
    status: Literal["Pending", "Approved", "Rejected"]


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    token = credentials.credentials

    try:
        auth_client = create_client(
            SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY
        )

        response = auth_client.auth.get_user(token)

        if response.user is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid or expired login session."
            )

        return response.user

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Authentication failed. Please log in again."
        )


def get_admin_user(current_user=Depends(get_current_user)):
    """Verify that the authenticated account is an active admin."""

    try:
        response = (
            supabase_admin
            .table("users")
            .select("user_id, full_name, email, role, is_active")
            .eq("user_id", str(current_user.id))
            .limit(1)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=403,
                detail="Admin access is required."
            )

        profile = response.data[0]

        if profile.get("role") != "admin" or not profile.get("is_active"):
            raise HTTPException(
                status_code=403,
                detail="You are not authorised to access this resource."
            )

        return profile

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to verify administrator account."
        )


def get_signed_image_url(image_path):
    """Generate a temporary URL for an image in the private bucket."""

    if not image_path:
        return None

    try:
        signed_response = (
            supabase_admin
            .storage
            .from_(BUCKET_NAME)
            .create_signed_url(image_path, 3600)
        )

        return (
            signed_response.get("signedURL")
            or signed_response.get("signedUrl")
        )

    except Exception:
        return None


@router.post("/submit", status_code=201)
def submit_waste_report(
    data: WasteReportRequest,
    current_user=Depends(get_current_user)
):
    try:
        report_data = {
            "user_id": str(current_user.id),
            "problem_type": data.problem_type,
            "area": data.area,
            "description": data.description,
            "latitude": data.latitude,
            "longitude": data.longitude,
        }

        response = (
            supabase_admin
            .table("waste_reports")
            .insert(report_data)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=500,
                detail="The report could not be saved."
            )

        return {
            "message": "Waste report submitted successfully.",
            "report": response.data[0],
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to submit your report. Please try again."
        )


@router.post("/{report_id}/image")
async def upload_report_image(
    report_id: int,
    image: UploadFile = File(...),
    current_user=Depends(get_current_user),
):
    storage_path = None

    try:
        content_type = image.content_type

        if content_type not in ALLOWED_TYPES:
            raise HTTPException(
                status_code=400,
                detail="Only JPEG, PNG and WebP images are allowed."
            )

        image_bytes = await image.read(MAX_FILE_SIZE + 1)

        if not image_bytes:
            raise HTTPException(
                status_code=400,
                detail="The uploaded image is empty."
            )

        if len(image_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=400,
                detail="Image size must not exceed 5 MB."
            )

        report_response = (
            supabase_admin
            .table("waste_reports")
            .select("report_id")
            .eq("report_id", report_id)
            .eq("user_id", str(current_user.id))
            .limit(1)
            .execute()
        )

        if not report_response.data:
            raise HTTPException(
                status_code=404,
                detail="Waste report not found."
            )

        extension = ALLOWED_TYPES[content_type]
        filename = f"{uuid4()}.{extension}"

        storage_path = (
            f"waste-reports/{current_user.id}/{filename}"
        )

        supabase_admin.storage.from_(BUCKET_NAME).upload(
            storage_path,
            image_bytes,
            file_options={
                "content-type": content_type,
                "upsert": "false",
            },
        )

        update_response = (
            supabase_admin
            .table("waste_reports")
            .update({"image_path": storage_path})
            .eq("report_id", report_id)
            .eq("user_id", str(current_user.id))
            .execute()
        )

        if not update_response.data:
            raise Exception("Could not link image to waste report.")

        return {
            "message": "Image uploaded successfully.",
            "image_path": storage_path,
        }

    except HTTPException:
        raise

    except Exception:
        if storage_path:
            try:
                supabase_admin.storage.from_(BUCKET_NAME).remove(
                    [storage_path]
                )
            except Exception:
                pass

        raise HTTPException(
            status_code=500,
            detail="Unable to upload image. Please try again."
        )

    finally:
        await image.close()


# RESIDENT: GET ONLY THE LOGGED-IN RESIDENT'S REPORTS
@router.get("/my-submissions")
def get_my_submissions(current_user=Depends(get_current_user)):
    try:
        user_id = str(current_user.id)

        # Retrieve only this resident's profile
        user_response = (
            supabase_admin
            .table("users")
            .select("user_id, full_name, email, phone")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        resident = (
            user_response.data[0]
            if user_response.data
            else {}
        )

        # Retrieve only reports belonging to this resident
        response = (
            supabase_admin
            .table("waste_reports")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )

        reports = response.data or []

        for report in reports:
            report["resident_name"] = resident.get(
                "full_name", "Resident"
            )

            report["resident_email"] = resident.get(
                "email", getattr(current_user, "email", "") or ""
            )

            report["resident_phone"] = resident.get("phone", "")

            report["image_url"] = get_signed_image_url(
                report.get("image_path")
            )

        return {
            "message": "Your submissions were retrieved successfully.",
            "total": len(reports),
            "reports": reports,
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve your submissions."
        )


# ADMIN: GET ALL WASTE REPORTS
@router.get("/admin/reports")
def get_all_reports(admin=Depends(get_admin_user)):
    try:
        response = (
            supabase_admin
            .table("waste_reports")
            .select("*")
            .order("created_at", desc=True)
            .execute()
        )

        reports = response.data or []

        user_ids = list({
            report["user_id"]
            for report in reports
            if report.get("user_id")
        })

        residents = {}

        if user_ids:
            users_response = (
                supabase_admin
                .table("users")
                .select("user_id, full_name, email, phone")
                .in_("user_id", user_ids)
                .execute()
            )

            residents = {
                user["user_id"]: user
                for user in (users_response.data or [])
            }

        for report in reports:
            resident = residents.get(report.get("user_id"), {})

            report["resident_name"] = resident.get(
                "full_name", "Unknown Resident"
            )

            report["resident_email"] = resident.get("email", "")
            report["resident_phone"] = resident.get("phone", "")

            report["image_url"] = get_signed_image_url(
                report.get("image_path")
            )

        return {
            "message": "Reports retrieved successfully.",
            "total": len(reports),
            "reports": reports,
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve waste reports."
        )


# ADMIN: APPROVE OR REJECT A REPORT
@router.patch("/admin/reports/{report_id}/status")
def update_report_status(
    report_id: int,
    data: ReportStatusRequest,
    admin=Depends(get_admin_user)
):
    try:
        response = (
            supabase_admin
            .table("waste_reports")
            .update({"status": data.status})
            .eq("report_id", report_id)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Waste report not found."
            )

        return {
            "message": f"Report status updated to {data.status}.",
            "report": response.data[0],
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to update report status."
        )
