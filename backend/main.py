import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from auth import router as auth_router
from reports import router as reports_router
from rewards import router as rewards_router
from withdrawals import router as withdrawals_router
from recycling import router as recycling_router

app = FastAPI(
    title="EcoCycly API",
    description="Backend API for the EcoCycly waste management platform",
    version="1.0.0"
)

allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

frontend_urls = os.getenv("FRONTEND_URL", "")
for url in frontend_urls.split(","):
    url = url.strip().rstrip("/")
    if url and url not in allowed_origins:
        allowed_origins.append(url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(auth_router)
app.include_router(reports_router)
app.include_router(rewards_router)
app.include_router(withdrawals_router)
app.include_router(recycling_router)

@app.get("/")
def home():
    return {"message": "Welcome to EcoCycly API", "status": "running"}

@app.get("/health")
def health_check():
    return {"status": "healthy"}
