
import json
import uuid
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

import torch
from PIL import Image
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from pydantic import BaseModel
from torchvision import models, transforms
from torch import nn

from config import supabase_admin
from reports import get_current_user, get_admin_user


router = APIRouter(prefix="/recycling", tags=["Recycling"])

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "models" / "ilorin_waste_classifier.pth"
CLASS_NAMES_PATH = BASE_DIR / "models" / "waste_class_names.json"

BUCKET_NAME = "waste-images"
MAX_FILE_SIZE = 5 * 1024 * 1024
POINTS_PER_KG = 50


# ==========================================
# LOAD EXISTING AI MODEL
# ==========================================

with open(CLASS_NAMES_PATH, "r") as file:
    class_names = json.load(file)

model = models.mobilenet_v3_small(weights=None)
model.classifier[3] = nn.Linear(
    model.classifier[3].in_features,
    len(class_names)
)

state_dict = torch.load(
    MODEL_PATH,
    map_location=torch.device("cpu"),
    weights_only=True
)

model.load_state_dict(state_dict)
model.eval()

transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])


def classify_image(image_bytes):
    try:
        image = Image.open(BytesIO(image_bytes)).convert("RGB")
        input_tensor = transform(image).unsqueeze(0)

        with torch.no_grad():
            outputs = model(input_tensor)
            probabilities = torch.softmax(outputs, dim=1)
            confidence, predicted_index = probabilities.max(dim=1)

        predicted_class = class_names[predicted_index.item()]

        return predicted_class, float(confidence.item())

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Image classification failed: {str(error)}"
        )


def calculate_points(quantity, unit):
    quantity = float(quantity or 0)
    unit = (unit or "").strip().lower()

    if unit == "pieces":
        return int(quantity)

    if unit == "kg":
        return int(quantity * POINTS_PER_KG)

    return 0


def get_signed_image_url(image_path):
    if not image_path:
        return None

    try:
        result = (
            supabase_admin.storage
            .from_(BUCKET_NAME)
            .create_signed_url(image_path, 3600)
        )

        return result.get("signedURL") or result.get("signedUrl")

    except Exception:
        return None


# ==========================================
# RESIDENT: SUBMIT RECYCLING MATERIAL
# ==========================================

@router.post("/submit", status_code=201)
async def submit_recycling(
    image: UploadFile = File(...),
    quantity: int = Form(...),
    quantity_unit: str = Form(...),
    area: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    accuracy: float | None = Form(None),
    current_user=Depends(get_current_user)
):
    user_id = str(current_user.id)

    if quantity <= 0:
        raise HTTPException(400, "Quantity must be greater than zero.")

    if quantity_unit not in ["Pieces", "kg"]:
        raise HTTPException(400, "Invalid quantity unit.")

    if not area.strip():
        raise HTTPException(400, "Community or area is required.")

    if image.content_type not in [
        "image/jpeg",
        "image/png",
        "image/webp"
    ]:
        raise HTTPException(400, "Upload a JPG, PNG or WEBP image.")

    image_bytes = await image.read()

    if not image_bytes:
        raise HTTPException(400, "The image is empty.")

    if len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(400, "Image must not exceed 5 MB.")

    try:
        # 1. AI classification
        predicted_class, confidence_score = classify_image(image_bytes)

        # 2. Find category
        category_response = (
            supabase_admin.table("waste_categories")
            .select("category_id, category_name, is_recyclable, is_active")
            .ilike("category_name", predicted_class.strip())
            .limit(1)
            .execute()
        )

        if not category_response.data:
            raise HTTPException(
                400,
                f"Category '{predicted_class}' was not found."
            )

        category = category_response.data[0]

        if not category.get("is_active") or not category.get("is_recyclable"):
            raise HTTPException(
                400,
                f"{predicted_class} is not currently eligible for recycling rewards."
            )

        # 3. Upload image
        extension = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp"
        }[image.content_type]

        image_path = f"{user_id}/{uuid.uuid4()}{extension}"

        supabase_admin.storage.from_(BUCKET_NAME).upload(
            path=image_path,
            file=image_bytes,
            file_options={
                "content-type": image.content_type,
                "upsert": "false"
            }
        )

        # 4. Save AI classification
        classification_response = (
            supabase_admin.table("waste_classifications")
            .insert({
                "user_id": user_id,
                "category_id": category["category_id"],
                "image_path": image_path,
                "confidence_score": confidence_score,
                "model_version": "MobileNetV3-Small"
            })
            .execute()
        )

        if not classification_response.data:
            raise Exception("Could not save AI classification.")

        classification_id = classification_response.data[0]["classification_id"]

        # 5. Save resident location
        now = datetime.now(timezone.utc).isoformat()

        location_response = (
            supabase_admin.table("resident_locations")
            .upsert({
                "user_id": user_id,
                "area": area.strip(),
                "latitude": latitude,
                "longitude": longitude,
                "location_accuracy_m": accuracy,
                "captured_at": now,
                "updated_at": now
            }, on_conflict="user_id")
            .execute()
        )

        if not location_response.data:
            raise Exception("Could not save resident location.")

        location_id = location_response.data[0]["location_id"]

        # 6. Save recycling submission
        estimated_points = calculate_points(quantity, quantity_unit)

        submission_response = (
            supabase_admin.table("recycling_submissions")
            .insert({
                "user_id": user_id,
                "classification_id": classification_id,
                "location_id": location_id,
                "pickup_area": area.strip(),
                "pickup_latitude": latitude,
                "pickup_longitude": longitude,
                "quantity": quantity,
                "quantity_unit": quantity_unit,
                "estimated_points": estimated_points,
                "awarded_points": 0,
                "status": "pending",
                "submitted_at": now
            })
            .execute()
        )

        if not submission_response.data:
            raise Exception("Could not save recycling submission.")

        submission = submission_response.data[0]

        return {
            "message": "Recycling submission received successfully.",
            "submission_id": submission["submission_id"],
            "reference_code": submission.get("reference_code"),
            "predicted_class": predicted_class,
            "confidence_score": confidence_score,
            "estimated_points": estimated_points,
            "status": "pending"
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to submit recycling material: {str(error)}"
        )


# ==========================================
# RESIDENT: VIEW OWN RECYCLING SUBMISSIONS
# ==========================================

@router.get("/my-submissions")
def get_my_recycling_submissions(
    current_user=Depends(get_current_user)
):
    try:
        response = (
            supabase_admin.table("recycling_submissions")
            .select(
                "submission_id, reference_code, classification_id, "
                "quantity, quantity_unit, estimated_points, "
                "awarded_points, status, submitted_at, verified_at"
            )
            .eq("user_id", str(current_user.id))
            .order("submitted_at", desc=True)
            .execute()
        )

        submissions = response.data or []

        # Fetch related details for resident history
        classification_ids = list({
            item["classification_id"]
            for item in submissions
            if item.get("classification_id")
        })

        classifications = []

        if classification_ids:
            classification_response = (
                supabase_admin.table("waste_classifications")
                .select("classification_id, category_id, confidence_score, image_path")
                .in_("classification_id", classification_ids)
                .execute()
            )
            classifications = classification_response.data or []

        classification_map = {
            item["classification_id"]: item
            for item in classifications
        }

        category_ids = list({
            item["category_id"]
            for item in classifications
            if item.get("category_id")
        })

        categories = []

        if category_ids:
            category_response = (
                supabase_admin.table("waste_categories")
                .select("category_id, category_name")
                .in_("category_id", category_ids)
                .execute()
            )
            categories = category_response.data or []

        category_map = {
            item["category_id"]: item["category_name"]
            for item in categories
        }

        for item in submissions:
            details = classification_map.get(
                item.get("classification_id"), {}
            )

            item["category_name"] = category_map.get(
                details.get("category_id"), "Unknown"
            )
            item["confidence_score"] = details.get("confidence_score")
            item["image_url"] = get_signed_image_url(
                details.get("image_path")
            )

        return {
            "total": len(submissions),
            "submissions": submissions
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve recycling submissions: {str(error)}"
        )


# ==========================================
# ADMIN: VIEW ALL RECYCLING SUBMISSIONS
# BATCH FETCHING - NO IMAGE URL GENERATION
# ==========================================

@router.get("/admin/submissions")
def get_all_recycling_submissions(
    admin=Depends(get_admin_user)
):
    try:
        # 1. Fetch submissions
        response = (
            supabase_admin.table("recycling_submissions")
            .select(
                "submission_id, reference_code, user_id, classification_id, "
                "quantity, quantity_unit, estimated_points, awarded_points, "
                "status, submitted_at"
            )
            .order("submitted_at", desc=True)
            .execute()
        )

        submissions = response.data or []

        if not submissions:
            return {
                "total": 0,
                "submissions": []
            }

        # 2. Collect IDs
        classification_ids = list({
            item["classification_id"]
            for item in submissions
            if item.get("classification_id")
        })

        user_ids = list({
            item["user_id"]
            for item in submissions
            if item.get("user_id")
        })

        # 3. Fetch classifications in one request
        classifications = []

        if classification_ids:
            classification_response = (
                supabase_admin.table("waste_classifications")
                .select(
                    "classification_id, category_id, confidence_score, image_path"
                )
                .in_("classification_id", classification_ids)
                .execute()
            )

            classifications = classification_response.data or []

        classification_map = {
            item["classification_id"]: item
            for item in classifications
        }

        # 4. Fetch categories in one request
        category_ids = list({
            item["category_id"]
            for item in classifications
            if item.get("category_id")
        })

        categories = []

        if category_ids:
            category_response = (
                supabase_admin.table("waste_categories")
                .select("category_id, category_name")
                .in_("category_id", category_ids)
                .execute()
            )

            categories = category_response.data or []

        category_map = {
            item["category_id"]: item["category_name"]
            for item in categories
        }

        # 5. Fetch residents in one request
        residents = []

        if user_ids:
            resident_response = (
                supabase_admin.table("users")
                .select("user_id, full_name, email, phone")
                .in_("user_id", user_ids)
                .execute()
            )

            residents = resident_response.data or []

        resident_map = {
            item["user_id"]: item
            for item in residents
        }

        # 6. Combine the information without generating image URLs
        for item in submissions:
            classification = classification_map.get(
                item.get("classification_id"), {}
            )

            item["category_name"] = category_map.get(
                classification.get("category_id"), "Unknown"
            )

            item["confidence_score"] = classification.get(
                "confidence_score"
            )

            item["resident"] = resident_map.get(
                item.get("user_id"), {}
            )

        return {
            "total": len(submissions),
            "submissions": submissions
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve admin submissions: {str(error)}"
        )


# ==========================================
# ADMIN: LOAD ONE SUBMISSION IMAGE ON DEMAND
# ==========================================

@router.get("/admin/submissions/{submission_id}/image-url")
def get_admin_submission_image(
    submission_id: str,
    admin=Depends(get_admin_user)
):
    try:
        submission_response = (
            supabase_admin.table("recycling_submissions")
            .select("classification_id")
            .eq("submission_id", submission_id)
            .limit(1)
            .execute()
        )

        if not submission_response.data:
            raise HTTPException(404, "Submission not found.")

        classification_id = submission_response.data[0].get(
            "classification_id"
        )

        if not classification_id:
            raise HTTPException(404, "Submission classification not found.")

        classification_response = (
            supabase_admin.table("waste_classifications")
            .select("image_path")
            .eq("classification_id", classification_id)
            .limit(1)
            .execute()
        )

        if not classification_response.data:
            raise HTTPException(404, "Submission image not found.")

        image_url = get_signed_image_url(
            classification_response.data[0].get("image_path")
        )

        if not image_url:
            raise HTTPException(404, "Unable to load submission image.")

        return {"image_url": image_url}

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to load submission image: {str(error)}"
        )


# ==========================================
# ADMIN: APPROVE OR REJECT RECYCLING
# ==========================================

class RecyclingStatusRequest(BaseModel):
    status: str


@router.patch("/admin/submissions/{submission_id}/status")
def update_recycling_status(
    submission_id: str,
    data: RecyclingStatusRequest,
    admin=Depends(get_admin_user)
):
    status = data.status.strip().lower()

    if status not in ["approved", "rejected"]:
        raise HTTPException(
            400,
            "Status must be approved or rejected."
        )

    try:
        existing = (
            supabase_admin.table("recycling_submissions")
            .select("submission_id, quantity, quantity_unit, status")
            .eq("submission_id", submission_id)
            .limit(1)
            .execute()
        )

        if not existing.data:
            raise HTTPException(404, "Recycling submission not found.")

        submission = existing.data[0]

        if (submission.get("status") or "").lower() != "pending":
            raise HTTPException(
                400,
                "This submission has already been reviewed."
            )

        awarded_points = (
            calculate_points(
                submission["quantity"],
                submission["quantity_unit"]
            )
            if status == "approved" else 0
        )

        update_response = (
            supabase_admin.table("recycling_submissions")
            .update({
                "status": status,
                "awarded_points": awarded_points,
                "verified_at": datetime.now(timezone.utc).isoformat()
            })
            .eq("submission_id", submission_id)
            .execute()
        )

        if not update_response.data:
            raise Exception("Could not update recycling submission.")

        return {
            "message": f"Recycling submission {status}.",
            "submission_id": submission_id,
            "status": status,
            "awarded_points": awarded_points
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to update recycling submission: {str(error)}"
        )
