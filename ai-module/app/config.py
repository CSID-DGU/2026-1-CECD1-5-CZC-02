"""AI 모듈 설정. 값은 프로젝트 폴더의 .env에서 바꾼다 (예시: .env.example)."""
import json
import os
from dotenv import load_dotenv

load_dotenv()


def _flag(name, default=""):
    """true/false, 비우면 None(모델 기본값을 따름)"""
    return {"true": True, "false": False}.get(os.getenv(name, default).strip().lower())


# Server: 로그인 검사가 없는 내부 서버라 기본은 이 PC 안에서만 받는다. 백엔드가 다른 PC에 있을 때만 바꾼다
SERVER_HOST = os.getenv("AI_SERVER_HOST", "127.0.0.1")
SERVER_PORT = int(os.getenv("AI_SERVER_PORT", "8000"))

# AI engine
# llm: 규칙 분석 + AI 모델 (모델이 답하지 못하면 규칙 결과만)
# rule: 규칙 분석만
AI_ENGINE = os.getenv("AI_ENGINE", "llm").lower()

# 모델을 어디서 부르는가
# ollama: 이 PC(또는 OLLAMA_BASE_URL)의 Ollama (기본값, 무료)
# server: 사내 모델 서버 (vLLM·LM Studio 등 OpenAI 호환 주소). MODEL_SERVER_* 를 채운다
# openai: OpenAI 우선, 실패·예산 초과 시 Ollama로 자동 전환. OPENAI_API_KEY가 없으면 Ollama만 사용한다 (유료)
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "ollama").lower()

# Ollama
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
# 기본 모델(메일 분석·답장 초안)·대기 시간은 D-019 (CPU에서 회의록 1건에 1~4분 걸려 300초까지 기다린다)
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b")
OLLAMA_TIMEOUT_SECONDS = float(os.getenv("OLLAMA_TIMEOUT_SECONDS", "300"))
# 모델이 한 번에 읽는 길이(토큰). 긴 원문은 자동으로 늘려 부른다. 메모리가 모자라면 4096까지 줄일 수 있다
OLLAMA_CONTEXT_TOKENS = int(os.getenv("OLLAMA_CONTEXT_TOKENS", "8192"))
OLLAMA_TEMPERATURE = float(os.getenv("OLLAMA_TEMPERATURE", "0.1"))
# 비우면 고정하지 않는다(서버 기본). 평가는 같은 입력에 같은 답이 나오도록 숫자를 넣는다 (eval/bench.py는 42로 고정)
OLLAMA_SEED = int(os.getenv("OLLAMA_SEED", "").strip()) if os.getenv("OLLAMA_SEED", "").strip() else None
# 생각 모드(thinking) 모델(qwen3.5·gemma4 등)은 Ollama가 기본으로 생각을 켜서 출력 한도·CPU 시간을 먹는다.
# 비우면 think 값을 보내지 않는다(모델 기본). false면 끄고 true면 켠다
OLLAMA_THINK = _flag("OLLAMA_THINK")
# 회의록 모델 (D-029). 비우면 OLLAMA_MODEL을 따른다
OLLAMA_MODEL_MINUTES = os.getenv("OLLAMA_MODEL_MINUTES", "gemma4:e4b").strip()
# 이력서·할 일 종류 모델. 비우면 회의록 모델을 따른다
OLLAMA_MODEL_RESUME = os.getenv("OLLAMA_MODEL_RESUME", "").strip()
OLLAMA_MODEL_TASK_TYPE = os.getenv("OLLAMA_MODEL_TASK_TYPE", "").strip()
# 회의록·이력서·할 일 종류 모델의 생각 모드. gemma4는 끄지 않으면 출력 한도를 생각에 써 버린다(D-027 측정). 비우면 OLLAMA_THINK를 따른다
OLLAMA_THINK_MINUTES = _flag("OLLAMA_THINK_MINUTES", "false")

# 사내 모델 서버 (LLM_PROVIDER=server)
# /v1 까지 적는다. 예: http://192.168.0.10:8000/v1
MODEL_SERVER_URL = os.getenv("MODEL_SERVER_URL", "").strip()
MODEL_SERVER_API_KEY = os.getenv("MODEL_SERVER_API_KEY", "").strip()
MODEL_SERVER_MODEL = os.getenv("MODEL_SERVER_MODEL", "").strip()
# 회의록·이력서·할 일 종류만 다른 모델로 부를 때. 비우면 MODEL_SERVER_MODEL
MODEL_SERVER_MODEL_MINUTES = os.getenv("MODEL_SERVER_MODEL_MINUTES", "").strip()
MODEL_SERVER_TIMEOUT_SECONDS = float(os.getenv("MODEL_SERVER_TIMEOUT_SECONDS", "300"))
# 긴 원문을 나눠 부를 때 모두 합쳐 쓰는 시간. 백엔드 대기(AI_MODULE_READ_TIMEOUT_MS)보다 짧아야 한다
LOCAL_TIMEOUT_SECONDS = MODEL_SERVER_TIMEOUT_SECONDS if LLM_PROVIDER == "server" else OLLAMA_TIMEOUT_SECONDS
# JSON만 답하게 하는 요청(response_format)을 받지 못하는 서버면 false
MODEL_SERVER_JSON_MODE = os.getenv("MODEL_SERVER_JSON_MODE", "true").strip().lower() != "false"
# 요청에 그대로 덧붙일 JSON. 예: Qwen3 생각 모드 끄기 {"chat_template_kwargs": {"enable_thinking": false}}
MODEL_SERVER_EXTRA_BODY = json.loads(os.getenv("MODEL_SERVER_EXTRA_BODY", "").strip() or "{}")

# OpenAI (유료, LLM_PROVIDER=openai일 때만)
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
OPENAI_MODEL_ANALYSIS = os.getenv("OPENAI_MODEL_ANALYSIS", "gpt-5.6-luna")
OPENAI_MODEL_REPLY = os.getenv("OPENAI_MODEL_REPLY", "gpt-5.6-terra")
OPENAI_TIMEOUT_SECONDS = float(os.getenv("OPENAI_TIMEOUT_SECONDS", "30"))
# 서버 프로세스 기준 월 누적 예상 비용 상한(USD). 재시작 시 초기화되므로 OpenAI 대시보드 예산 한도도 함께 설정할 것.
OPENAI_MONTHLY_BUDGET_USD = float(os.getenv("OPENAI_MONTHLY_BUDGET_USD", "10"))
# 비워두면 전송하지 않는다. 예: low, medium
OPENAI_REASONING_EFFORT = os.getenv("OPENAI_REASONING_EFFORT", "").strip()

# Embedding classifier
# 기본은 끔. 켜려면 requirements-optional.txt를 설치한다(모델을 내려받는다).
EMBEDDING_CLASSIFIER_ENABLED = os.getenv("EMBEDDING_CLASSIFIER_ENABLED", "false").lower() == "true"
EMBEDDING_MODEL_NAME = os.getenv("EMBEDDING_MODEL_NAME", "BAAI/bge-m3")
EMBEDDING_ACTION_THRESHOLD = float(os.getenv("EMBEDDING_ACTION_THRESHOLD", "0.52"))
EMBEDDING_BUSINESS_THRESHOLD = float(os.getenv("EMBEDDING_BUSINESS_THRESHOLD", "0.50"))

# Entity extractor
# Optional GLiNER extractor for customer/product/attendee hints.
GLINER_ENABLED = os.getenv("GLINER_ENABLED", "false").lower() == "true"
GLINER_MODEL_NAME = os.getenv("GLINER_MODEL_NAME", "urchade/gliner_multi-v2.1")
GLINER_THRESHOLD = float(os.getenv("GLINER_THRESHOLD", "0.35"))

# Timezone
TIMEZONE = "Asia/Seoul"
