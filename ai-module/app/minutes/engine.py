"""회의록 엔진: 메모·메일 텍스트 → meeting_note 초안 (DRAFT).

순서: 전처리 → LLM(5문항 또는 사람별 3칸, 항목마다 원문 인용) → 규칙 검증 → 스키마 검사.
- 근거가 원문에 글자 그대로 없는 항목은 버린다 (공백 차이만 허용하고, 저장은 원문 쪽 글자로).
- 긴 원문은 나눠 부르고 합친다. 다 하지 못하면 이유를 fallback_reason에 남긴다.
- 빈 문항은 missingFields에 적는다. LIGHT는 perPerson[n].칸 (n은 0부터, D-018).
- LLM을 못 쓰면 빈 회의록 + 전 문항 missingFields. 지어내지 않는다.
"""
import json
import re
import time
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from app.config import LOCAL_TIMEOUT_SECONDS, OLLAMA_TEMPERATURE
from app.llm import LLMError, LLMRequest, LLMResponse, LLMUnavailable, generate
from app.minutes.preprocess import prepare_source, split_source
from app.minutes.prompts import (
    FIELD_NAMES,
    FULL_OUTPUT_SCHEMA,
    FULL_SYSTEM_PROMPT,
    LIGHT_OUTPUT_SCHEMA,
    LIGHT_SYSTEM_PROMPT,
    MAIL_FULL_SYSTEM_PROMPT,
    PER_PERSON_FIELDS,
    build_user_prompt,
)
from app.minutes.schemas import MinutesRequest

SCHEMA_PATH = Path(__file__).resolve().parents[3] / "contracts" / "meeting_note.schema.json"
QUOTE_CHARS = "\"'“”‘’「」『』"
LINE_BULLETS = "-*•·▶ \t"
# 이보다 긴 원문은 나눠 부른다. 한 번에 부르면 답이 길이 한도에서 끊기고, 문맥이 짧은 모델은 앞부분을 놓친다
CHUNK_CHARS = 2500


@dataclass
class MinutesResult:
    note: Dict[str, Any]
    llm_provider: str = "rule"
    llm_model: Optional[str] = None
    fallback_reason: Optional[str] = None
    dropped_items: List[Dict[str, Any]] = field(default_factory=list)


def build_meeting_note(request: MinutesRequest) -> MinutesResult:
    is_email = any(ref.sourceType == "EMAIL" for ref in request.sourceRefs)
    source = prepare_source(request.text, is_email=is_email)
    participants = link_participants(request)
    names = [participant["displayName"] for participant in participants]
    mode = request.mode or detect_mode(source, names)
    base = {
        "noteId": request.noteId,
        "sourceRefs": [ref.model_dump() for ref in request.sourceRefs],
        "occurredAt": request.occurredAt,
        "location": request.location,
        "mode": mode,
        "participants": participants,
    }

    full = mode == "FULL"
    # 메일은 메일용 지시문 (누가 쓴 메일인지·공손한 질문·상황 공유). LIGHT(여러 명 방문)는 메모 전용이고 나누지 않는다
    answer = ask_llm(
        split_source(source, CHUNK_CHARS) if full else [source],
        lambda part: LLMRequest(
            task="minutes",
            system=(MAIL_FULL_SYSTEM_PROMPT if is_email else FULL_SYSTEM_PROMPT) if full else LIGHT_SYSTEM_PROMPT,
            user=build_user_prompt(part, request.occurredAt, request.location, names, is_email=is_email),
            json_schema=FULL_OUTPUT_SCHEMA if full else LIGHT_OUTPUT_SCHEMA,
            schema_name="meeting_note_full" if full else "meeting_note_light",
            max_output_tokens=2000,
            temperature=OLLAMA_TEMPERATURE,
            keep_partial=True,
        ),
    )
    response = answer.response
    if response is None:
        return MinutesResult(note=empty_note(base, participants), fallback_reason=answer.reason)

    data = answer.data
    dropped: List[Dict[str, Any]] = []
    if full:
        fields = {name: clean_items(data.get(name), source, name, dropped) for name in FIELD_NAMES}
        move_attendee_info_out_of_commitments(fields)
        fields["discussion"] = drop_discussion_repeats(fields, dropped)
        note = assemble(base, fields, None, generated_by="LLM", llm_model=response.model)
    else:
        per_person = clean_per_person(data.get("perPerson"), source, participants, dropped)
        note = assemble(base, {name: [] for name in FIELD_NAMES}, per_person, generated_by="LLM", llm_model=response.model)

    errors = schema_errors(note)
    if errors:  # 규칙 검증을 거쳤으므로 정상이면 일어나지 않는다. 형식이 깨진 회의록을 내보내지 않는다.
        reason = f"회의록 스키마 검사 실패: {errors[0]}"
        return MinutesResult(note=empty_note(base, participants), fallback_reason=reason, dropped_items=dropped)
    return MinutesResult(note=note, llm_provider=response.provider, llm_model=response.model,
                         fallback_reason=answer.reason, dropped_items=dropped)


# ---------- 모델 호출 ----------

@dataclass
class Answer:
    response: Optional[LLMResponse] = None   # 마지막으로 성공한 답. 하나도 없으면 None
    data: Dict[str, List[Any]] = field(default_factory=dict)
    reason: Optional[str] = None


def ask_llm(parts: List[str], to_request: Callable[[str], LLMRequest], clock: Callable[[], float] = time.monotonic) -> Answer:
    """부분마다 불러 문항별 목록을 잇는다. 남은 시간에 다음 부분을 끝낼 수 없으면 거기까지만 정리한다."""
    answer = Answer()
    reasons: List[str] = []
    started, slowest, done = clock(), 0.0, 0
    for part in parts:
        part_started = clock()
        if slowest and part_started - started + slowest > LOCAL_TIMEOUT_SECONDS:
            reasons.append("정해진 시간 안에 끝나지 않음")
            break
        try:
            response = generate(to_request(part))
        except (LLMUnavailable, LLMError) as exception:
            reasons.append(str(exception))
            slowest = max(slowest, clock() - part_started)
            continue
        slowest = max(slowest, clock() - part_started)
        done += 1
        answer.response = response
        if response.fallback_reason:
            reasons.append(response.fallback_reason)
        if response.partial:
            reasons.append("답이 길어 일부 항목이 빠졌을 수 있음")
        for key, value in (response.data if isinstance(response.data, dict) else {}).items():
            if isinstance(value, list):
                answer.data.setdefault(key, []).extend(value)
    if 0 < done < len(parts):
        reasons.insert(0, f"원문을 {len(parts)}부분으로 나눠 {done}부분만 정리함")
    answer.reason = " / ".join(dict.fromkeys(reasons)) or None
    return answer


# ---------- 참석자·모드 ----------

def compact(name: Optional[str]) -> str:
    return re.sub(r"\s+", "", name or "")


def link_participants(request: MinutesRequest) -> List[Dict[str, Any]]:
    """만난 사람 이름에 A의 식별 결과를 이름이 같으면 연결한다. 식별 결과에만 있는 사람도 참석자로 넣는다."""
    resolutions = {compact(r.mention.name): r for r in request.identityResolutions if compact(r.mention.name)}
    names: List[str] = []
    for name in [*request.attendees, *(r.mention.name for r in request.identityResolutions)]:
        if name and name.strip() and compact(name) not in {compact(n) for n in names}:
            names.append(name.strip())

    participants = []
    for name in names:
        resolution = resolutions.get(compact(name))
        participants.append({
            "displayName": name,
            "resolutionId": resolution.resolutionId if resolution else None,
            "personId": resolution.personId if resolution else None,
        })
    return participants


def detect_mode(source: str, names: List[str]) -> str:
    """만난 사람 2명 이상이 각자 줄 머리에 이름으로 적혀 있으면 사람별로 적은 다인 방문 메모(LIGHT)로 본다."""
    if len(names) < 2:
        return "FULL"
    line_heads = [compact(line.lstrip(LINE_BULLETS)) for line in source.split("\n")]
    led = sum(1 for name in names if any(head.startswith(compact(name)) for head in line_heads))
    return "LIGHT" if led >= 2 else "FULL"


# ---------- 항목 검증 ----------

def find_evidence(evidence: str, source: str) -> Optional[str]:
    """근거가 원문에 있으면 원문 쪽 글자를 돌려준다. 공백·줄바꿈 차이만 허용한다.

    LLM이 줄을 이어 붙이거나(`[내가 할 일]- 11월…`) 근거 전체를 대괄호로 감싸는 경우가 있어,
    공백을 모두 빼고 비교하고 바깥 대괄호·괄호는 한 겹 벗겨 다시 찾는다. 글자 자체가 다르면 버린다.
    """
    stripped = evidence.strip().strip(QUOTE_CHARS).strip()
    candidates = [stripped]
    if len(stripped) > 2 and stripped[0] in "[(" and stripped[-1] in "])":
        candidates.append(stripped[1:-1].strip().strip(QUOTE_CHARS).strip())
    for candidate in candidates:
        span = _find_ignoring_space(candidate, source)
        if span is not None:
            return span
    return None


def _find_ignoring_space(text: str, source: str) -> Optional[str]:
    needle = re.sub(r"\s+", "", text)
    if not needle:
        return None
    positions = [index for index, char in enumerate(source) if not char.isspace()]
    at = "".join(source[index] for index in positions).find(needle)
    if at < 0:
        return None
    return source[positions[at]:positions[at + len(needle) - 1] + 1]


def clean_item(raw: Any, source: str) -> Tuple[Optional[Dict[str, str]], Optional[str]]:
    """(정리된 항목, 버린 이유). 항목이 유효하면 이유는 None."""
    if not isinstance(raw, dict):
        return None, "항목 형식 오류"
    text = raw.get("text").strip() if isinstance(raw.get("text"), str) else ""
    evidence = raw.get("evidence") if isinstance(raw.get("evidence"), str) else ""
    if not text or not evidence.strip():
        return None, "text 또는 evidence 없음"
    span = find_evidence(evidence, source)
    if span is None:
        return None, "근거가 원문에 없음"
    return {"text": text, "evidence": span}, None


def drop(dropped: List[Dict[str, Any]], field_name: str, raw: Any, reason: str) -> None:
    raw = raw if isinstance(raw, dict) else {}
    dropped.append({
        "field": field_name,
        "text": raw.get("text") if isinstance(raw.get("text"), str) else None,
        "evidence": raw.get("evidence") if isinstance(raw.get("evidence"), str) else None,
        "reason": reason,
    })


def clean_items(raw_items: Any, source: str, field_name: str, dropped: List[Dict[str, Any]]) -> List[Dict[str, str]]:
    items, seen = [], set()
    for raw in raw_items if isinstance(raw_items, list) else []:
        item, reason = clean_item(raw, source)
        if item is None:
            drop(dropped, field_name, raw, reason)
            continue
        key = (compact(item["text"]), item["evidence"])
        if key in seen:
            continue
        seen.add(key)
        items.append(item)
    return items


def drop_discussion_repeats(fields: Dict[str, List[Dict[str, str]]], dropped: List[Dict[str, Any]]) -> List[Dict[str, str]]:
    """discussion은 다른 4문항에 속하지 않는 내용이므로, 같은 근거가 다른 문항에 있으면 discussion에서 뺀다."""
    elsewhere = {compact(item["evidence"]) for name in FIELD_NAMES if name != "discussion" for item in fields[name]}
    kept = []
    for item in fields["discussion"]:
        if compact(item["evidence"]) in elsewhere:
            drop(dropped, "discussion", item, "다른 문항과 같은 근거")
        else:
            kept.append(item)
    return kept


ATTENDEE_INFO = re.compile(r"참석자|참석\s*인원")
PROMISE_MARKERS = re.compile(r"겠습니다|겠음|기로|예정|보내|송부|전달|공유|회신|준비|까지")


def move_attendee_info_out_of_commitments(fields: Dict[str, List[Dict[str, str]]]) -> None:
    """참석자 안내("참석자는 저와 최샘플 대리 두 명입니다")는 약속이 아니다. commitments에 들어오면 discussion으로 옮긴다.

    약속에 두면 할 일 초안으로 만들어져 사람이 일일이 취소해야 한다. 근거에 약속 표현("~하겠습니다", "~까지")이
    함께 있으면 약속일 수 있으므로 그대로 둔다. 내용을 버리지는 않는다.
    """
    kept = []
    for item in fields["commitments"]:
        if ATTENDEE_INFO.search(item["evidence"]) and not PROMISE_MARKERS.search(item["evidence"]):
            text = re.sub(r"\s*\(고객 측\)\s*$", "", item["text"]).strip() or item["text"]
            if all(compact(other["evidence"]) != compact(item["evidence"]) for other in fields["discussion"]):
                fields["discussion"].append({"text": text, "evidence": item["evidence"]})
        else:
            kept.append(item)
    fields["commitments"] = kept


def match_raw_person(name: str, raw_by_name: Dict[str, Dict[str, Any]]) -> Optional[str]:
    """만난 사람 이름에 맞는 LLM 답의 키. 글자가 같으면 그것, 아니면 직함만 다른 하나("김예시" ↔ "김예시 부장").

    메모에 "김예시 부장:"처럼 적으면 LLM이 직함을 붙여 답해서, 글자가 같은 것만 받으면 칸이 통째로 비었다.
    앞부분이 같은 답이 둘 이상이면 누구 것인지 알 수 없으므로 고르지 않는다.
    """
    key = compact(name)
    if key in raw_by_name:
        return key
    close = [raw_key for raw_key in raw_by_name if raw_key.startswith(key) or key.startswith(raw_key)]
    return close[0] if len(close) == 1 else None


def clean_per_person(raw_people: Any, source: str, participants: List[Dict[str, Any]],
                     dropped: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """사람별 3칸. 만난 사람 순서대로 만들고, 목록에 없는 사람의 칸은 버린다 (목록이 비었으면 원문에 이름이 있는 사람만)."""
    raw_by_name: Dict[str, Dict[str, Any]] = {}
    for raw in raw_people if isinstance(raw_people, list) else []:
        if isinstance(raw, dict) and isinstance(raw.get("displayName"), str) and compact(raw["displayName"]):
            raw_by_name.setdefault(compact(raw["displayName"]), raw)

    people = [(p["displayName"], p["personId"]) for p in participants]
    if not people:
        people = [(raw["displayName"].strip(), None) for key, raw in raw_by_name.items() if key in compact(source)]
    matched = {name: match_raw_person(name, raw_by_name) for name, _ in people}
    known = {key for key in matched.values() if key}
    for key, raw in raw_by_name.items():
        if key not in known:
            for slot in PER_PERSON_FIELDS:
                if raw.get(slot) is not None:
                    drop(dropped, f"perPerson.{slot}", raw.get(slot), f"만난 사람 목록에 없는 사람({raw['displayName']})")

    result = []
    for name, person_id in people:
        raw = raw_by_name.get(matched[name], {}) if matched[name] else {}
        entry: Dict[str, Any] = {"displayName": name, "personId": person_id}
        for slot in PER_PERSON_FIELDS:
            entry[slot] = None
            if raw.get(slot) is not None:
                item, reason = clean_item(raw[slot], source)
                if item is None:
                    drop(dropped, f"perPerson.{slot}", raw[slot], reason)
                entry[slot] = item
        result.append(entry)
    return result


# ---------- 조립 ----------

def missing_fields(fields: Dict[str, List[Any]], per_person: Optional[List[Dict[str, Any]]]) -> List[str]:
    if per_person is None:
        return [name for name in FIELD_NAMES if not fields[name]]
    return [
        f"perPerson[{index}].{slot}"
        for index, person in enumerate(per_person)
        for slot in PER_PERSON_FIELDS
        if person[slot] is None
    ]


def assemble(base: Dict[str, Any], fields: Dict[str, List[Any]], per_person: Optional[List[Dict[str, Any]]],
             generated_by: str, llm_model: Optional[str]) -> Dict[str, Any]:
    note = {**base, "fields": fields}
    if per_person is not None:
        note["perPerson"] = per_person
    note.update({
        "missingFields": missing_fields(fields, per_person),
        "uncertainSegments": [],
        "status": "DRAFT",
        "generatedBy": generated_by,
        "llmModel": llm_model,
    })
    return note


def empty_note(base: Dict[str, Any], participants: List[Dict[str, Any]]) -> Dict[str, Any]:
    """LLM을 못 썼을 때. 내용은 비우고 모든 칸을 missingFields에 적는다."""
    fields = {name: [] for name in FIELD_NAMES}
    per_person = None
    if base["mode"] == "LIGHT":
        per_person = [{"displayName": p["displayName"], "personId": p["personId"],
                       **{slot: None for slot in PER_PERSON_FIELDS}} for p in participants]
    note = assemble(base, fields, per_person, generated_by="RULE", llm_model=None)
    if per_person is not None and not per_person:
        note["missingFields"] = list(FIELD_NAMES)  # 사람도 모르면 칸 단위로 적을 수 없으므로 5문항 전부
    return note


@lru_cache(maxsize=1)
def _validator():
    try:
        from jsonschema import Draft202012Validator
    except ImportError:
        return None
    if not SCHEMA_PATH.exists():  # contracts 폴더 없이 배포된 경우 검사를 건너뛴다
        return None
    return Draft202012Validator(json.loads(SCHEMA_PATH.read_text(encoding="utf-8")))


def schema_errors(note: Dict[str, Any]) -> List[str]:
    validator = _validator()
    if validator is None:
        return []
    return [f"{list(error.path)}: {error.message}" for error in validator.iter_errors(note)]
