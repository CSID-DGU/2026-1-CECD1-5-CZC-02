"""LLM 제공자 공통 인터페이스.

호출하는 코드는 이 인터페이스만 알고, 실제로 어떤 모델 서버를 쓸지는 router가 정한다.
"""
import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, Optional, Protocol


@dataclass(frozen=True)
class LLMRequest:
    task: str                                   # "analysis" | "reply" | "minutes" | "resume" | "task_type"
    system: str                                 # 고정 지시문 + 예시 (프롬프트 캐시 대상이므로 앞에 둔다)
    user: str                                   # 매번 바뀌는 컨텍스트 + 본문
    json_schema: Optional[Dict[str, Any]] = None
    schema_name: str = "result"
    max_output_tokens: int = 700
    temperature: float = 0.1
    keep_partial: bool = False                  # 답이 길이 한도에서 끊기면 완성된 항목만 살린다 (빠진 내용을 사람이 확인하는 과제만)


@dataclass
class LLMResponse:
    data: Any                                   # json_schema가 있으면 dict, 없으면 str
    provider: str
    model: str
    input_tokens: int = 0
    cached_input_tokens: int = 0
    output_tokens: int = 0
    latency_ms: int = 0
    estimated_cost_usd: float = 0.0
    fallback_reason: Optional[str] = None
    partial: bool = False                       # 답이 길이 한도에서 끊겨 완성된 항목만 담았다
    extra: Dict[str, Any] = field(default_factory=dict)


class LLMError(RuntimeError):
    """제공자 호출 실패. router가 잡아서 다음 제공자로 넘어간다."""


class LLMUnavailable(RuntimeError):
    """모든 제공자가 실패. 호출부는 규칙/템플릿 결과로 폴백한다."""


class LLMProvider(Protocol):
    name: str

    def model_for(self, task: str) -> str: ...

    def generate(self, request: LLMRequest) -> LLMResponse: ...


def close_truncated_json(value: str) -> str:
    """중간에 끊긴 JSON에서 마지막으로 완성된 항목({...})까지만 남기고 괄호를 닫는다."""
    closers = {"{": "}", "[": "]"}
    open_brackets, in_string, escaped, best = [], False, False, None
    for index, char in enumerate(value):
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char in closers:
            open_brackets.append(closers[char])
        elif open_brackets and char == open_brackets[-1]:
            open_brackets.pop()
            if char == "}":
                best = value[:index + 1] + "".join(reversed(open_brackets))
    return best or value


def parse_json_object(value: str, truncated: bool = False) -> Dict[str, Any]:
    """모델 출력에서 JSON 객체를 꺼낸다. 앞뒤에 설명이 붙은 경우도 처리한다."""
    if truncated:
        value = close_truncated_json(value)
    try:
        parsed = json.loads(value)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", value, re.DOTALL)
        if not match:
            raise LLMError("LLM response does not contain a JSON object.")
        try:
            parsed = json.loads(match.group(0))
        except json.JSONDecodeError as exception:
            raise LLMError("LLM response JSON is malformed.") from exception

    if not isinstance(parsed, dict):
        raise LLMError("LLM response JSON is not an object.")
    return parsed
