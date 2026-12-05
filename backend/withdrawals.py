
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import Literal
from datetime import datetime, timezone

from config import supabase_admin
from withdrawals_config import withdrawals_supabase
from reports import get_current_user, get_admin_user
from rewards import calculate_points


router = APIRouter(prefix="/withdrawals", tags=["Withdrawals"])

MINIMUM_WITHDRAWAL_POINTS = 300
NAIRA_PER_POINT = 1


class WithdrawalRequest(BaseModel):
    points_requested: int = Field(ge=300)
    bank_name: str = Field(min_length=2, max_length=100)
    account_name: str = Field(min_length=2, max_length=100)
    account_number: str = Field(
        min_length=8,
        max_length=20,
        pattern=r"^[0-9]+$"
    )


def get_withdrawal_balance(user_id: str):
    # Get approved recycling submissions from the original database.
    submissions_response = (
        supabase_admin.table("recycling_submissions")
        .select(
            "quantity, quantity_unit, verified_quantity, status"
        )
        .eq("user_id", user_id)
        .execute()
    )

    approved_points = 0

    for item in submissions_response.data or []:
        status = (item.get("status") or "").strip().lower()

        if status == "approved":
            quantity = item.get("verified_quantity")

            if quantity is None:
                quantity = item.get("quantity", 0)

            approved_points += calculate_points(
                quantity,
                item.get("quantity_unit")
            )

    # Check requests already stored in the new database.
    requests_response = (
        withdrawals_supabase.table("withdrawal_requests")
        .select("points_requested, status")
        .eq("user_id", user_id)
        .execute()
    )

    reserved_points = 0

    for item in requests_response.data or []:
        status = (item.get("status") or "").strip().lower()

        # Pending, approved and paid requests have already used these points.
        if status in ["pending", "approved", "paid"]:
            reserved_points += int(item.get("points_requested") or 0)

    available_points = max(0, approved_points - reserved_points)

    return {
        "approved_points": approved_points,
        "reserved_points": reserved_points,
        "available_points": available_points,
        "available_cash_value": available_points * NAIRA_PER_POINT,
        "minimum_withdrawal_points": MINIMUM_WITHDRAWAL_POINTS,
        "can_withdraw": available_points >= MINIMUM_WITHDRAWAL_POINTS,
        "points_needed": max(
            0,
            MINIMUM_WITHDRAWAL_POINTS - available_points
        )
    }


@router.get("/summary")
def withdrawal_summary(current_user=Depends(get_current_user)):
    try:
        return get_withdrawal_balance(str(current_user.id))
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve withdrawal information."
        )


@router.post("/request")
def create_withdrawal_request(
    request: WithdrawalRequest,
    current_user=Depends(get_current_user)
):
    user_id = str(current_user.id)

    try:
        balance = get_withdrawal_balance(user_id)

        if not balance["can_withdraw"]:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"You need at least {MINIMUM_WITHDRAWAL_POINTS} "
                    "available points to request a withdrawal."
                )
            )

        if request.points_requested > balance["available_points"]:
            raise HTTPException(
                status_code=400,
                detail="You cannot withdraw more points than your available balance."
            )

        amount_naira = request.points_requested * NAIRA_PER_POINT

        response = (
            withdrawals_supabase.table("withdrawal_requests")
            .insert({
                "user_id": user_id,
                "points_requested": request.points_requested,
                "amount_naira": amount_naira,
                "bank_name": request.bank_name.strip(),
                "account_name": request.account_name.strip(),
                "account_number": request.account_number.strip(),
                "status": "pending"
            })
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=500,
                detail="Your withdrawal request could not be saved."
            )

        saved_request = response.data[0]

        return {
            "message": "Your withdrawal request has been submitted successfully.",
            "withdrawal_id": saved_request["withdrawal_id"],
            "points_requested": request.points_requested,
            "amount_naira": amount_naira,
            "status": "pending"
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to submit your withdrawal request."
        )


@router.get("/my-requests")
def get_my_withdrawal_requests(current_user=Depends(get_current_user)):
    try:
        response = (
            withdrawals_supabase.table("withdrawal_requests")
            .select(
                "withdrawal_id, points_requested, amount_naira, "
                "bank_name, account_name, status, admin_note, "
                "requested_at, reviewed_at"
            )
            .eq("user_id", str(current_user.id))
            .order("requested_at", desc=True)
            .execute()
        )

        return {"requests": response.data or []}

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve your withdrawal history."
        )

class AdminWithdrawalStatusRequest(BaseModel):
    status: Literal["approved", "rejected", "paid"]
    admin_note: str | None = Field(default=None, max_length=500)


# ADMIN: VIEW ALL WITHDRAWAL REQUESTS
@router.get("/admin/requests")
def get_all_withdrawal_requests(admin=Depends(get_admin_user)):
    try:
        response = (
            withdrawals_supabase.table("withdrawal_requests")
            .select(
                "withdrawal_id, user_id, points_requested, amount_naira, "
                "bank_name, account_name, account_number, status, "
                "admin_note, requested_at, reviewed_at, reviewed_by"
            )
            .order("requested_at", desc=True)
            .execute()
        )

        requests = response.data or []

        user_ids = list({
            item["user_id"]
            for item in requests
            if item.get("user_id")
        })

        residents = {}

        if user_ids:
            users_response = (
                supabase_admin.table("users")
                .select("user_id, full_name, email, phone")
                .in_("user_id", user_ids)
                .execute()
            )

            residents = {
                item["user_id"]: item
                for item in (users_response.data or [])
            }

        for item in requests:
            resident = residents.get(item.get("user_id"), {})

            item["resident_name"] = resident.get(
                "full_name", "Unknown Resident"
            )
            item["resident_email"] = resident.get("email", "")
            item["resident_phone"] = resident.get("phone", "")

        return {
            "message": "Withdrawal requests retrieved successfully.",
            "total": len(requests),
            "requests": requests
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve withdrawal requests."
        )


# ADMIN: REVIEW A WITHDRAWAL REQUEST
@router.patch("/admin/requests/{withdrawal_id}/status")
def update_withdrawal_status(
    withdrawal_id: str,
    data: AdminWithdrawalStatusRequest,
    admin=Depends(get_admin_user)
):
    try:
        existing_response = (
            withdrawals_supabase.table("withdrawal_requests")
            .select("withdrawal_id, status, admin_note")
            .eq("withdrawal_id", withdrawal_id)
            .limit(1)
            .execute()
        )

        if not existing_response.data:
            raise HTTPException(
                status_code=404,
                detail="Withdrawal request not found."
            )

        existing = existing_response.data[0]
        current_status = existing["status"]
        new_status = data.status

        allowed_transitions = {
            "pending": ["approved", "rejected"],
            "approved": ["paid"],
            "rejected": [],
            "paid": []
        }

        if new_status not in allowed_transitions.get(current_status, []):
            raise HTTPException(
                status_code=400,
                detail=f"Cannot change a withdrawal from {current_status} to {new_status}."
            )

        update_data = {
            "status": new_status,
            "admin_note": (
                data.admin_note.strip()
                if data.admin_note is not None
                else existing.get("admin_note")
            ),
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "reviewed_by": admin["user_id"]
        }

        update_response = (
            withdrawals_supabase.table("withdrawal_requests")
            .update(update_data)
            .eq("withdrawal_id", withdrawal_id)
            .eq("status", current_status)
            .execute()
        )

        if not update_response.data:
            raise HTTPException(
                status_code=409,
                detail="This request has already been updated. Please refresh."
            )

        return {
            "message": f"Withdrawal request {new_status} successfully.",
            "request": update_response.data[0]
        }

    except HTTPException:
        raise

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to update withdrawal request."
        )
