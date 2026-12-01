"""SpeakEasy AI service. Run: uvicorn main:app --port 8000"""
from contextlib import asynccontextmanager
from typing import Literal

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, File, Form, HTTPException, UploadFile  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402

import photo  # noqa: E402
import replies  # noqa: E402
from llm import LLMClient  # noqa: E402
from matcher import SymbolMatcher  # noqa: E402
from ngram import NgramModel  # noqa: E402
from predictor import Predictor  # noqa: E402

llm = LLMClient()
matcher = SymbolMatcher()
predictor = Predictor(NgramModel.from_seed(), matcher, llm)


@asynccontextmanager
async def lifespan(_app):
    # Loaded before serving: importing torch in a thread would starve /predict.
    matcher.load_embeddings()
    matcher.warm(predictor.ngram.vocabulary)
    yield


app = FastAPI(title="SpeakEasy AI", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class Context(BaseModel):
    time: str = Field("", max_length=100)
    board_name: str = Field("", max_length=100)
    caregiver_text: str = Field("", max_length=500)


class PredictRequest(BaseModel):
    tapped: list[str] = Field(default_factory=list, max_length=100)
    context: Context = Field(default_factory=Context)
    user_history: list[str] = Field(default_factory=list, max_length=200)
    mode: Literal["ngram", "llm", "hybrid"] = "hybrid"


@app.get("/health")
def health():
    return {
        "ok": True,
        "llm_configured": llm.configured,
        "embeddings_ready": matcher.embeddings is not None,
        "symbols": len(matcher.symbols),
    }


@app.post("/predict")
async def predict(req: PredictRequest):
    return await predictor.predict(req.tapped, req.context.model_dump(), req.user_history, req.mode)


@app.post("/photo2board")
async def photo2board(image: UploadFile = File(...), title: str = Form("")):
    data = await image.read(photo.MAX_BYTES + 1)
    if len(data) > photo.MAX_BYTES:
        raise HTTPException(413, "Image is larger than 10MB")
    try:
        return await photo.photo_to_board(data, title, llm, matcher)
    except photo.BadImage:
        raise HTTPException(415, "Not a readable image") from None


class ReplyRequest(BaseModel):
    caregiver_text: str = Field("", max_length=500)


@app.post("/reply_suggestions")
async def reply_suggestions(req: ReplyRequest):
    return await replies.suggest(req.caregiver_text, llm, matcher)
