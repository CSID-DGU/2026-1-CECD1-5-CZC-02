"""사내 모델 서버 제공자. vLLM·LM Studio·llama.cpp 등 OpenAI 호환 /chat/completions 주소를 부른다."""
import json
import re
import time
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

from app.config import (MODEL_SERVER_API_KEY, MODEL_SERVER_EXTRA_BODY, MODEL_SERVER_JSON_MODE, MODEL_SERVER_MODEL,
                        MODEL_SERVER_MODEL_MINUTES, MODEL_SERVER_TIMEOUT_SECONDS, MODEL_SERVER_URL)
from app.llm.base import LLMError, LLMRequest, LLMResponse, parse_json_object

MINUTES_MODEL_TASKS = {"minutes", "resume", "task_type"}
THINKING = re.compile(r"<think>.*?</think>", re.DOTALL)


class ServerProvider:
    name = "server"

    def __init__(self, base_url: str = MODEL_SERVER_URL, api_key: str = MODEL_SERVER_API_KEY,
                 model: str = MODEL_SERVER_MODEL, minutes_model: str = MODEL_SERVER_MODEL_MINUTES,
                 timeout_seconds: Optional[float] = None, json_mode: bool = MODEL_SERVER_JSON_MODE,
                 extra_body: Optional[Dict[str, Any]] = None):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.minutes_model = minutes_model
        self.timeout_seconds = timeout_seconds or MODEL_SERVER_TIMEOUT_SECONDS
        self.json_mode = json_mode
        self.extra_body = MODEL_SERVER_EXTRA_BODY if extra_body is None else extra_body

    def model_for(self, task: str) -> str:
        return (self.minutes_model if task in MINUTES_MODEL_TASKS else "") or self.model

    def generate(self, request: LLMRequest) -> LLMResponse:
        if not self.base_url or not self.model:
            raise LLMError("MODEL_SERVER_URL 또는 MODEL_SERVER_MODEL 설정이 비어 있음")
        model = self.model_for(request.task)
        payload: Dict[str, Any] = {
            "model": model,
            "messages": [{"role": "system", "content": request.system}, {"role": "user", "content": request.user}],
            "max_tokens": request.max_output_tokens,
            "temperature": request.temperature,
            "stream": False,
        }
        if request.json_schema is not None and self.json_mode:
            payload["response_format"] = {"type": "json_object"}
        payload.update(self.extra_body)

        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        http_request = urllib.request.Request(f"{self.base_url}/chat/completions", method="POST", headers=headers,
                                              data=json.dumps(payload, ensure_ascii=False).encode("utf-8"))
        started = time.perf_counter()
        try:
            with urllib.request.urlopen(http_request, timeout=self.timeout_seconds) as response:
                envelope = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exception:
            # 모델 이름 오타·문맥 길이 초과처럼 서버가 알려 준 이유를 남긴다
            detail = exception.read().decode("utf-8", errors="replace")[:300]
            raise LLMError(f"Model server returned {exception.code}: {detail}") from exception
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exception:
            raise LLMError(f"Model server request failed: {exception}") from exception

        try:
            choice = envelope["choices"][0]
            text, cut_off = choice["message"]["content"], choice.get("finish_reason") == "length"
        except (KeyError, IndexError, TypeError) as exception:
            raise LLMError("Model server response has no message content.") from exception
        text = THINKING.sub("", text).strip() if isinstance(text, str) else ""
        if not text:
            # 생각 모드가 켜진 모델은 답 길이를 생각에 다 써서 내용이 비기도 한다
            raise LLMError("모델이 답을 내기 전에 길이 한도에 걸림. MODEL_SERVER_EXTRA_BODY로 생각 모드를 끄세요."
                           if cut_off else "Model server response content is empty.")

        usage = envelope.get("usage") or {}
        partial = request.keep_partial and cut_off
        return LLMResponse(
            data=parse_json_object(text, partial) if request.json_schema is not None else text,
            provider=self.name,
            model=model,
            input_tokens=int(usage.get("prompt_tokens") or 0),
            output_tokens=int(usage.get("completion_tokens") or 0),
            latency_ms=int((time.perf_counter() - started) * 1000),
            partial=partial,
        )
