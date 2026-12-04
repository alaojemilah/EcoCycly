# for AI classifier
import torch
import torch.nn as nn
from torchvision import models, transforms
from PIL import Image
import json
from pathlib import Path
import hashlib
import traceback
import altair as alt


import streamlit as st
import pandas as pd
from login import show_login
from auth import logout_user
from db import (
    save_waste_report,
    get_all_reports,
    upload_waste_image,
    save_waste_classification,
    save_recycling_submission,
    get_resident_location,
    save_resident_location,
    get_user_recycling_stats,
    get_map_reports,
    get_pending_recycling_submissions,
    approve_recycling_submission,
    reject_recycling_submission,
    get_waste_image_url
)
from streamlit_geolocation import streamlit_geolocation

import folium
from streamlit_folium import st_folium


# ==================================
# LOAD AI WASTE CLASSIFICATION MODEL
# ==================================

BASE_DIR = Path(__file__).parent

MODEL_PATH = BASE_DIR / "models" / "ilorin_waste_classifier.pth"

CLASS_NAMES_PATH = BASE_DIR / "models" / "waste_class_names.json"


# Load waste category names
with open(CLASS_NAMES_PATH, "r") as file:
    class_names = json.load(file)


# Create MobileNetV3 Small architecture
model = models.mobilenet_v3_small(weights=None)

# Update final classification layer
model.classifier[3] = nn.Linear(
    model.classifier[3].in_features,
    len(class_names)
)


# Load trained model weights
state_dict = torch.load(
    MODEL_PATH,
    map_location=torch.device("cpu"),
    weights_only=True
)

model.load_state_dict(state_dict)

model.eval()


# Image preprocessing
transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])

st.set_page_config(
    page_title="EcoCycly",
    page_icon="♻️",
    layout="wide"
)

# ==================================
# USER AUTHENTICATION
# ==================================

if not st.session_state.get("authenticated", False):
    show_login()
    st.stop()

user = st.session_state["user"]
user_id = user["user_id"]

st.sidebar.write(f"Welcome, {user['full_name']}")

if st.sidebar.button("Logout"):
    logout_user()
    st.rerun()

role = str(user.get("role", "user")).strip().lower()

# ==================================
# ROLE-BASED NAVIGATION
# ==================================


if role == "admin":
    pages = [
        "Home",
        "Dashboard",
        "Report Waste",
        "Area Analysis",
        "Waste2Earn",
        "Waste Map"
    ]

else:
    pages = [
        "Home",
        "Dashboard",
        "Report Waste",
        "Waste2Earn"
    ]


page = st.sidebar.radio(
    "Navigation",
    pages,
    index=0
)


# EcoCycly Home / Landing Page
if page == "Home":

    st.title("♻️ Welcome to EcoCycly")

    st.header("Cleaner Communities Start With Us")

    st.write(
        "EcoCycly is a smart community waste management platform "
        "designed to make waste reporting, monitoring and recycling easier."
    )

    st.markdown("### About EcoCycly")

    st.write(
        "Through image-based waste classification, location tracking "
        "and data analysis, EcoCycly helps residents report waste "
        "disposal problems, monitor community waste challenges and "
        "participate in responsible recycling."
    )

    st.markdown("### What You Can Do With EcoCycly")

    st.markdown("""
    - **Report Waste:** Submit waste reports with pictures and location details.
    - **Monitor Communities:** Explore reports and identify areas with recurring waste challenges.
    - **Waste2Earn:** Submit recyclable materials and earn reward points.
    - **Waste Map:** Explore reported waste locations on an interactive map.
    """)

    st.markdown("### Building Cleaner Communities Together")

    st.write(
        "Every report counts. Every recycling effort matters. "
        "Together, we can build cleaner and more sustainable communities."
    )


# Dashboard

elif page == "Dashboard":

    st.title("Dashboard")

    reports = get_all_reports( 
        user_id=user_id,
        is_admin=(role == "admin")
)
        

    total_reports = len(reports)

    pending_reports = (
        (reports["status"] == "Pending").sum()
        if not reports.empty else 0
    )

    resolved_reports = (
        (reports["status"] == "Resolved").sum()
        if not reports.empty else 0
    )

    total_areas = (
        reports["area"].nunique()
        if not reports.empty else 0
    )

    col1, col2, col3, col4 = st.columns(4)

    col1.metric("Total Reports", total_reports)
    col2.metric("Pending Reports", pending_reports)
    col3.metric("Resolved Reports", resolved_reports)
    col4.metric("Areas Reporting", total_areas)

    st.subheader("Recent Waste Reports")

    if not reports.empty:

        st.dataframe(
            reports[
                ["report_id", "area", "problem_type",
                 "description", "status", "created_at"]
            ],
            use_container_width=True
        )

    else:
        st.info("No waste reports have been submitted yet.")



elif page == "Report Waste":

    st.title("📸 Report Waste")

    st.write(
        "Help keep your community clean by reporting waste disposal "
        "problems. Add a photo, describe the issue and share its location."
    )


    # GPS LOCATION
    st.subheader("📍 Waste Location")

    location = streamlit_geolocation()

    latitude = None
    longitude = None
    accuracy = None

    if location and location.get("latitude") is not None:

        latitude = location["latitude"]
        longitude = location["longitude"]
        accuracy = location.get("accuracy")

        st.success("Location captured successfully!")

        st.write("Latitude:", latitude)
        st.write("Longitude:", longitude)

        accuracy = location.get("accuracy")

    else:
        st.info(
            "Click the location button and allow "
            "your browser to access your location."
        )

    # CAMERA FEATURE
    st.subheader("Capture Waste Image")

    captured_image = st.camera_input(
        "Take a picture of the waste",
        key="waste_report_camera"
    )



    # WASTE REPORT FORM
    with st.form("waste_report_form"):

        area = st.text_input(
            "Community or area name"
        )

        waste_type = st.selectbox(
            "Type of waste problem",
            [
                "Waste dumped in a gutter",
                "Illegal dumping",
                "Overflowing waste collection point",
                "No accessible collection point",
                "Other"
            ]
        )

        description = st.text_area(
            "Describe the problem (Optional)"
        )

        submitted = st.form_submit_button(
            "Submit Report"
        )

        if submitted:

            if captured_image is None:
                st.error("Please take a picture of the waste.")

            elif not area.strip():
                st.error("Please enter an area name.")

            else:
                try:
                    report_id = save_waste_report(
                        area=area.strip(),
                        problem_type=waste_type,
                        description=description.strip(),
                        latitude=latitude,
                        longitude=longitude,
                        accuracy=accuracy,
                        image_bytes=captured_image.getvalue(),
                        image_content_type=captured_image.type,
                        user_id=user_id
                    )

                    st.success(
                        f"Report submitted successfully! "
                        f"Your Report ID is {report_id}."
                    )

                except Exception as e:
                    st.error(f"Report submission failed: {e}")



# ==================================
# AREA ANALYSIS
# ==================================

elif page == "Area Analysis":

    st.header("Area Analysis")

    st.write(
        "Explore waste reports across communities and identify "
        "where reported waste problems are most concentrated."
    )

    reports = get_all_reports(
        user_id=user_id,
        is_admin=(role == "admin")
    )

    if reports.empty:

        st.info("No waste reports are available for analysis yet.")

    else:

        # Prepare report data
        reports = reports.copy()
        reports["area"] = reports["area"].fillna("").str.strip()
        reports = reports[reports["area"] != ""]

        if reports.empty:
            st.info(
                "No reports with valid community names are available for analysis."
            )
            st.stop()

        # Standardise report statuses
        reports["status"] = (
            reports["status"]
            .fillna("Unknown")
            .str.strip()
            .str.title()
        )

        # Group reports by community
        area_analysis = (
            reports.groupby("area")
            .agg(
                Waste_Reports=("report_id", "count"),
                Pending_Reports=(
                    "status",
                    lambda x: (x == "Pending").sum()
                ),
                Resolved_Reports=(
                    "status",
                    lambda x: (x == "Resolved").sum()
                )
            )
            .reset_index()
            .rename(columns={"area": "Community"})
        )

        # Rank communities from highest to lowest
        area_analysis = area_analysis.sort_values(
            by="Waste_Reports",
            ascending=False
        ).reset_index(drop=True)

        # Summary metrics
        col1, col2, col3 = st.columns(3)

        col1.metric(
            "Communities Reporting",
            area_analysis["Community"].nunique()
        )

        col2.metric(
            "Total Waste Reports",
            len(reports)
        )

        col3.metric(
            "Pending Reports",
            (reports["status"] == "Pending").sum()
        )

        # ----------------------------------
        # BAR CHART
        # ----------------------------------

        st.subheader("Waste Reports by Community")

        st.caption(
            "Communities are ranked by the number of submitted "
            "waste reports. The darkest bar represents the highest count."
        )

        highest_count = area_analysis["Waste_Reports"].max()

        area_analysis["Bar_Color"] = area_analysis[
            "Waste_Reports"
        ].apply(
            lambda x: "Highest" if x == highest_count else "Other"
        )

        chart = (
            alt.Chart(area_analysis)
            .mark_bar(cornerRadiusEnd=5)
            .encode(
                x=alt.X(
                    "Community:N",
                    sort="-y",
                    title="Community",
                    axis=alt.Axis(labelAngle=-35)
                ),
                y=alt.Y(
                    "Waste_Reports:Q",
                    title="Number of Reports",
                    axis=alt.Axis(
                        tickMinStep=1,
                        grid=True,
                        gridColor="#E5E7EB",
                        gridDash=[3, 3],
                        gridOpacity=0.8
                    )
                ),
                color=alt.Color(
                    "Bar_Color:N",
                    scale=alt.Scale(
                        domain=["Highest", "Other"],
                        range=["#142B6F", "#4169E1"]
                    ),
                    legend=None
                ),
                tooltip=[
                    alt.Tooltip("Community:N", title="Community"),
                    alt.Tooltip(
                        "Waste_Reports:Q",
                        title="Total Reports"
                    ),
                    alt.Tooltip(
                        "Pending_Reports:Q",
                        title="Pending Reports"
                    ),
                    alt.Tooltip(
                        "Resolved_Reports:Q",
                        title="Resolved Reports"
                    )
                ]
            )
            .properties(height=400)
        )

        st.altair_chart(
            chart,
            use_container_width=True
        )

        # ----------------------------------
        # COMMUNITY ANALYSIS TABLE
        # ----------------------------------

        st.subheader("Detailed Community Analysis")

        table_data = area_analysis.drop(
            columns=["Bar_Color"]
        )

        table_data = table_data.rename(
            columns={
                "Waste_Reports": "Total Reports",
                "Pending_Reports": "Pending Reports",
                "Resolved_Reports": "Resolved Reports"
            }
        )

        st.dataframe(
            table_data,
            use_container_width=True,
            hide_index=True
        )

        st.caption(
            "A higher report count indicates more reported waste "
            "problems, not necessarily a higher total waste volume. "
            "Collection-point and population data would be needed "
            "for a more comprehensive community priority assessment."
        )

# ==================================
# WASTE2EARN
# ==================================

elif page == "Waste2Earn":

    st.header("♻️ Waste2Earn")

    
    st.write(
        "Capture recyclable waste, identify its category "
        "using AI and submit the quantity."
    )

    # ----------------------------------
    # REWARD POINTS DASHBOARD
    # ----------------------------------

    st.subheader("🏆 Your Rewards")

    stats = get_user_recycling_stats(user_id)

    col1, col2, col3, col4 = st.columns(4)

    col1.metric(
    "Cash Eligible",
    f"₦{stats['cash_eligible']:,}"
    
    )

    col2.metric(
        "Pending Points",
        stats["pending_points"]
    )

    col3.metric(
    "Approved Points",
    stats["total_points"]
    
    )

    col4.metric(
    "Total Submissions",
    stats["total_submissions"]
    
    )

    st.caption(
    "Pending points are estimated rewards awaiting admin verification. "
    "Total points include only rewards already awarded. "
    "Every 150 approved points qualifies for ₦150. "
    "Eligible payments are made offline after verification."
    
    )

    st.divider()

    # ----------------------------------
    # RECYCLING SUBMISSION HISTORY
    # ----------------------------------

    st.subheader("📋 Recycling Submission History")

    history = stats["submission_history"].copy()

    if history.empty:
        st.info("You have not made any recycling submissions yet.")

    else:
        history["Submission Reference"] = history["reference_code"].apply(
            lambda x: f"SUB-{int(x):04d}" if pd.notna(x) else "N/A"
        )

        history_display = history[
            [
                "Submission Reference",
                "quantity",
                "quantity_unit",
                "estimated_points",
                "awarded_points",
                "status",
                "submitted_at"
            ]
        ].copy()

        history_display = history_display.rename(
            columns={
                "quantity": "Quantity",
                "quantity_unit": "Unit",
                "estimated_points": "Estimated Points",
                "awarded_points": "Awarded Points",
                "status": "Status",
                "submitted_at": "Date Submitted"
            }
        )

        st.dataframe(
            history_display,
            use_container_width=True,
            hide_index=True
        )

    st.divider()

    # ----------------------------------
    # 1. CAPTURE CURRENT GPS LOCATION
    # ----------------------------------

    st.subheader("📍 Your Current Location")

    location = streamlit_geolocation()

    latitude = None
    longitude = None
    accuracy = None

    if location and location.get("latitude") is not None:

        latitude = location["latitude"]
        longitude = location["longitude"]
        accuracy = location.get("accuracy")

        st.success("Location captured successfully!")

        st.write("Latitude:", latitude)
        st.write("Longitude:", longitude)

    else:

        st.info(
            "Click the location button and allow your browser "
            "to access your current location."
        )

    # ----------------------------------
    # 2. ENTER COMMUNITY OR AREA
    # ----------------------------------

    area = st.text_input(
        "Community or Area",
        placeholder="Enter your community or area name",
        key="waste2earn_area"
    )

    st.divider()

    # ----------------------------------
    # 3. CAPTURE RECYCLABLE WASTE IMAGE
    # ----------------------------------

    st.subheader("Capture Recyclable Waste")

    captured_image = st.camera_input(
        "Take a picture of your waste",
        key="waste2earn_camera"
    )

    if captured_image is not None:

        image_bytes = captured_image.getvalue()

        image_signature = hashlib.sha256(
            image_bytes
        ).hexdigest()

        # Reset old classification when a new image is captured
        if st.session_state.get(
            "waste2earn_image_signature"
        ) != image_signature:

            st.session_state["waste2earn_image_signature"] = image_signature

            st.session_state.pop("predicted_class", None)
            st.session_state.pop("confidence_score", None)

        image = Image.open(captured_image).convert("RGB")

        # ----------------------------------
        # 4. AI WASTE CLASSIFICATION
        # ----------------------------------

        if st.button("Classify Waste"):

            try:

                input_tensor = transform(image).unsqueeze(0)

                with torch.no_grad():

                    outputs = model(input_tensor)

                    probabilities = torch.softmax(outputs, dim=1)

                    confidence, predicted_index = probabilities.max(dim=1)

                predicted_class = class_names[
                    predicted_index.item()
                ]

                confidence_score = confidence.item()

                st.session_state["predicted_class"] = predicted_class
                st.session_state["confidence_score"] = confidence_score

            except Exception as error:

                st.error(f"Classification failed: {error}")

        # ----------------------------------
        # 5. DISPLAY CLASSIFICATION
        # ----------------------------------

        if st.session_state.get("predicted_class"):

            predicted_class = st.session_state["predicted_class"]

            confidence_score = st.session_state["confidence_score"]

            st.success(f"Identified Waste: {predicted_class}")

            st.metric(
                "Prediction Confidence",
                f"{confidence_score * 100:.2f}%"
            )

            st.divider()

            # ----------------------------------
            # 6. ENTER QUANTITY AND SUBMIT
            # ----------------------------------

            st.subheader("Enter Waste Quantity")

            quantity_unit = st.selectbox(
                "Select Unit",
                ["Pieces", "kg"],
                key="waste2earn_quantity_unit"
            )

            quantity_text = st.text_input(
                "Enter quantity",
                placeholder="e.g. 5",
                key="waste2earn_quantity"
            )

            
            if st.button("Submit to Waste2Earn"):

                if latitude is None or longitude is None:

                    st.error("Please capture your current GPS location.")

                elif not area.strip():

                    st.error("Please enter your community or area.")

                elif not quantity_text.strip():

                    st.warning("Please enter the quantity.")

                elif not quantity_text.strip().isdigit():

                    st.warning("Please enter a whole number.")

                elif int(quantity_text) <= 0:

                    st.warning("Quantity must be greater than zero.")

                elif predicted_class.strip().lower() == "trash":

                    st.error(
                        "Trash is not recyclable, Please submit an item "
                        "from one of these categories: Paper, Metal, Glass, "
                        "Plastic or Cardboard."
                    )

                else:

                    stage = "Uploading waste image"

                    try:

                        quantity = int(quantity_text)

                        image_path = upload_waste_image(
                            uploaded_file=captured_image.getvalue(),
                            user_id=user_id,
                            content_type=captured_image.type
                        )

                        stage = "Saving waste classification"

                        classification_id = save_waste_classification(
                            user_id=user_id,
                            category_name=predicted_class,
                            image_path=image_path,
                            confidence_score=confidence_score,
                            model_version="MobileNetV3-Small"
                        )

                        stage = "Saving recycling submission"

                        reference_code = save_recycling_submission(
                            user_id=user_id,
                            classification_id=classification_id,
                            quantity=quantity,
                            quantity_unit=quantity_unit,
                            area=area.strip(),
                            latitude=latitude,
                            longitude=longitude,
                            accuracy=accuracy
                        )

                        st.session_state["recycling_success"] = reference_code
                        st.rerun()

                    except Exception:

                        st.error(
                            f"Submission failed during: {stage}"
                        )

                        st.code(traceback.format_exc())

    # ----------------------------------
    # DISPLAY SUBMISSION CONFIRMATION
    # ----------------------------------

    if st.session_state.get("recycling_success") is not None:

        st.success(
            f"Your recycling submission was successful! "
            f"Your Recycling ID is "
            f"{st.session_state['recycling_success']}."
        )

       

# Waste Map
elif page == "Waste Map":

    st.header("🗺️ Waste Location Map")

    st.write(
        "View reported waste locations across communities."
    )

    reports = get_map_reports(
        user_id=user_id,
        is_admin=(role == "admin")
    )

    if reports.empty:

        st.info("No reports with GPS coordinates available yet.")

    else:

        # Calculate map centre
        center_lat = reports["latitude"].mean()
        center_lon = reports["longitude"].mean()

        waste_map = folium.Map(
            location=[center_lat, center_lon],
            zoom_start=13
        )

        # Marker colours based on report status
        status_colors = {
            "Pending": "red",
            "Reviewed": "orange",
            "Approved": "blue",
            "Rejected": "gray",
            "Collected": "green",
            "Resolved": "darkgreen"
        }

        for _, row in reports.iterrows():

            color = status_colors.get(
                row["status"],
                "blue"
            )

            popup_text = f"""
            <b>Report ID:</b> {row['report_id']}<br>
            <b>Area:</b> {row['area']}<br>
            <b>Problem:</b> {row['problem_type']}<br>
            <b>Description:</b> {row['description']}<br>
            <b>Status:</b> {row['status']}
            """

            folium.Marker(
                location=[
                    row["latitude"],
                    row["longitude"]
                ],
                popup=folium.Popup(
                    popup_text,
                    max_width=300
                ),
                tooltip=f"Report {row['report_id']}",
                icon=folium.Icon(color=color)
            ).add_to(waste_map)

        st_folium(
            waste_map,
            width=1000,
            height=600
        )

        st.success(
            f"{len(reports)} waste report(s) displayed on the map."
        )