"""FULL 약속·다음 접촉 / LIGHT 후속 조치 → task 계약 형식의 초안."""

import json
from datetime import datetime
from pathlib import Path

from jsonschema import Draft202012Validator

from .classifier import classify_task
from .dates import resolve_due_date


CONTRACTS = Path(__file__).resolve().parents[3] / "contracts"


def _validator(name: str) -> Draft202012Validator:
    return Draft202012Validator(json.loads(
        (CONTRACTS / f"{name}.schema.json").read_text(encoding="utf-8")
    ))


def _due_date(item: dict, occurred_at: str | None) -> str | None:
    """기한은 요약(text)에서 먼저 찾고, 요약에 날짜 표현이 빠졌으면 근거 문장(evidence)에서 찾는다.

    LLM이 "12월 8일까지 설명서 전달"을 "설명서 전달"로 줄여 쓰면 기한이 사라졌다. 근거는 원문 그대로이고,
    근거에 날짜가 둘 이상이거나 조건부 표현이면 resolve_due_date가 날짜를 정하지 않는다.
    """
    return resolve_due_date(item["text"], occurred_at) or resolve_due_date(item["evidence"], occurred_at)


def extract_tasks(note: dict, *, assignee: str | None = None, type_suggester=None) -> list[dict]:
    """assignee는 호출자가 명시한 우리 쪽 사용자 ID만 사용한다.

    고객 측 약속은 고객의 일을 대신 배정하지 않고 이행 확인 초안으로 남긴다.
    FULL의 복수 참석자 중 상대방을 임의로 선택하지 않는다.
    """
    _validator("meeting_note").validate(note)
    if note.get("occurredAt"):
        datetime.strptime(note["occurredAt"], "%Y-%m-%dT%H:%M:%S")
    items = []
    if note["mode"] == "LIGHT":
        for index, person in enumerate(note.get("perPerson", [])):
            if person["followUp"]:
                items.append((person["followUp"], person["personId"], index))
    else:
        participants = note["participants"]
        counterpart = participants[0]["personId"] if len(participants) == 1 else None
        for field in ("commitments", "nextContact"):
            items.extend((item, counterpart, "full") for item in note["fields"][field])

    tasks = []
    seen = set()
    task_validator = _validator("task")
    for item, counterpart, context in items:
        key = (item["text"], item["evidence"], counterpart, context)
        if key in seen:
            continue
        seen.add(key)
        customer_side = "(고객 측)" in item["text"]
        content = item["text"]
        if customer_side:
            content = f"{content} — 이행 여부 확인"
        kind, confidence = ("NONE", 0.0) if customer_side else classify_task(content)
        source = "RULE"
        if not customer_side and kind == "NONE" and type_suggester is not None:
            suggestion = type_suggester(content)
            if suggestion in _validator("task").schema["properties"]["taskType"]["enum"] and suggestion != "NONE":
                kind, confidence, source = suggestion, 0.0, "LLM"
        task = {
            "taskId": f"t_{note['noteId'][3:]}_{len(tasks) + 1}",
            "noteId": note["noteId"],
            "content": content,
            "dueDate": None if customer_side else _due_date(item, note.get("occurredAt")),
            "dueDateIsDefault": False,
            "assignee": None if customer_side else assignee,
            "counterpartPersonId": counterpart,
            "commitmentKind": "IMPLICIT" if customer_side else "EXPLICIT",
            "taskType": kind,
            "taskTypeConfidence": confidence,
            "taskTypeSource": source,
            "evidence": item["evidence"],
            "status": "DRAFT",
        }
        task_validator.validate(task)
        tasks.append(task)
    return tasks
