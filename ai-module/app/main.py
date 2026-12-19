"""FastAPI 메인 앱"""
import sys

# Windows 콘솔(cp949)에서 한글/이모지 로그 출력 시 UnicodeEncodeError로 죽는 것을 방지
try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from app.config import AI_ENGINE, LLM_PROVIDER, SERVER_HOST, SERVER_PORT
from app.llm import get_router
from app.routes.analyze import router as analyze_router
from app.routes.minutes import router as minutes_router
from app.identity.api import router as identity_router
from app.tasks.api import router as tasks_router
from app.resumes.api import router as resumes_router
from app.schemas.models import AiErrorResponse


@asynccontextmanager
async def lifespan(_: FastAPI):
    print(f"AI Module: http://{SERVER_HOST}:{SERVER_PORT} / engine={AI_ENGINE} / provider={LLM_PROVIDER} / {used_models()}", flush=True)
    yield


app = FastAPI(
    lifespan=lifespan,
    title="SalesBreeze AI Module",
    description="메일 분석·회의록·할 일·인물·이력서 AI 모듈",
    version="1.0.0"
)

# 라우터 등록
app.include_router(analyze_router)
app.include_router(minutes_router)
app.include_router(identity_router)
app.include_router(tasks_router)
app.include_router(resumes_router)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
    exception: RequestValidationError
) -> JSONResponse:
    error = AiErrorResponse(
        errorCode="AI_VALIDATION_ERROR",
        message="AI Module 요청 DTO 검증에 실패했습니다.",
        details={"errors": exception.errors()}
    )
    return JSONResponse(status_code=422, content=jsonable_encoder(error))


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exception: HTTPException) -> JSONResponse:
    error = AiErrorResponse(
        errorCode="AI_MODULE_ERROR",
        message=str(exception.detail),
        details={"statusCode": exception.status_code}
    )
    return JSONResponse(status_code=exception.status_code, content=jsonable_encoder(error))


@app.get("/")
async def root():
    """루트 엔드포인트"""
    return {
        "message": "AI module running",
        "docs": "/docs",
        "health": "/health"
    }


@app.get("/settings", include_in_schema=False)
async def model_settings():
    """어떤 모델을 부르는지 (모델 교체 확인용). 주소·키는 보여 주지 않는다."""
    return {"engine": AI_ENGINE, "provider": LLM_PROVIDER, "models": used_models()}


def used_models() -> dict:
    provider = get_router().providers[0]
    return {task: provider.model_for(task) for task in ("analysis", "reply", "minutes", "resume", "task_type")}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=SERVER_HOST,
        port=SERVER_PORT,
        reload=False
    )
