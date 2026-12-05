
from fastapi import APIRouter, Depends, HTTPException

from config import supabase_admin
from reports import get_current_user

router = APIRouter(prefix="/rewards", tags=["Rewards"])

POINTS_PER_KG = 50
NAIRA_PER_POINT = 1
MINIMUM_WITHDRAWAL_POINTS = 300


def calculate_points(quantity, unit):
    """
    Calculate recycling points using 50 points per kilogram.
    Supports kilograms and grams.
    """
    quantity = float(quantity or 0)
    unit = (unit or "").strip().lower()

    if unit in ["kg", "kilogram", "kilograms"]:
        kilograms = quantity
    elif unit in ["g", "gram", "grams"]:
        kilograms = quantity / 1000
    else:
        return 0

    return round(kilograms * POINTS_PER_KG)


@router.get("/my-rewards")
def get_my_rewards(current_user=Depends(get_current_user)):
    try:
        response = (
            supabase_admin
            .table("recycling_submissions")
            .select(
                "submission_id, reference_code, quantity, quantity_unit, "
                "verified_quantity, estimated_points, awarded_points, "
                "status, submitted_at, verified_at"
            )
            .eq("user_id", str(current_user.id))
            .order("submitted_at", desc=True)
            .execute()
        )

        submissions = response.data or []

        approved_points = 0
        pending_points = 0
        approved_submissions = 0

        for item in submissions:
            status = (item.get("status") or "").strip().lower()

            if status == "approved":
                verified_quantity = item.get("verified_quantity")

                quantity = (
                    verified_quantity
                    if verified_quantity is not None
                    else item.get("quantity", 0)
                )

                points = calculate_points(
                    quantity,
                    item.get("quantity_unit")
                )

                approved_points += points
                approved_submissions += 1

                # Display the newly calculated points in the history.
                item["awarded_points"] = points

            elif status == "pending":
                points = calculate_points(
                    item.get("quantity"),
                    item.get("quantity_unit")
                )

                pending_points += points
                item["estimated_points"] = points

        accumulated_cash_value = approved_points * NAIRA_PER_POINT

        can_withdraw = (
            approved_points >= MINIMUM_WITHDRAWAL_POINTS
        )

        points_to_withdraw = max(
            0,
            MINIMUM_WITHDRAWAL_POINTS - approved_points
        )

        return {
            "accumulated_cash_value": accumulated_cash_value,
            "approved_points": approved_points,
            "total_points": approved_points,
            "pending_points": pending_points,
            "approved_submissions": approved_submissions,
            "total_submissions": len(submissions),
            "minimum_withdrawal_points": MINIMUM_WITHDRAWAL_POINTS,
            "can_withdraw": can_withdraw,
            "points_to_withdraw": points_to_withdraw,
            "history": submissions
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve rewards: {str(error)}"
        )
