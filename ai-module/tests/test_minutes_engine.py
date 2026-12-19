"""회의록 엔진(app/minutes) 테스트. LLM은 가짜 provider로 바꿔 네트워크 없이 돈다."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

from app.llm import LLMResponse, LLMUnavailable
from app.minutes import engine
from app.minutes.engine import build_meeting_note, detect_mode
from app.minutes.preprocess import clean_email_body, prepare_source, split_source
from app.minutes.prompts import (
    FIELD_NAMES,
    FULL_SYSTEM_PROMPT,
    MAIL_EXAMPLE_OUTPUT,
    MAIL_EXAMPLE_TEXT,
    MAIL_FULL_SYSTEM_PROMPT,
    PER_PERSON_FIELDS,
)
from app.minutes.schemas import MinutesRequest
from eval.minutes.score import is_perfect, load_cases, score

CONTRACTS_DIR = Path(__file__).resolve().parents[2] / "contracts"
VALIDATOR = Draft202012Validator(json.loads((CONTRACTS_DIR / "meeting_note.schema.json").read_text(encoding="utf-8")))
CASES = load_cases()
CASE_IDS = [case["caseId"] for case in CASES]

MEMO = """가상전자 홍길동 부장 미팅
- 견적서는 이번 주 금요일까지 메일로 보내드리기로 함
- 11월 첫 주에 다시 뵙기로"""


def item(text, evidence):
    return {"text": text, "evidence": evidence}


def fake_llm(monkeypatch, data, calls=None):
    def fake_generate(request):
        if calls is not None:
            calls.append(request)
        return LLMResponse(data=data(request) if callable(data) else data, provider="ollama", model="fake-model")

    monkeypatch.setattr(engine, "generate", fake_generate)


def full_output(**fields):
    return {name: fields.get(name, []) for name in FIELD_NAMES}


def request_for(text=MEMO, **overrides):
    payload = {
        "sourceRefs": [{"sourceId": "src_101", "sourceType": "MEETING_NOTE"}],
        "text": text,
        "occurredAt": "2026-10-14T15:00:00",
        "attendees": ["홍길동 부장"],
        **overrides,
    }
    return MinutesRequest(**payload)


def assert_valid(note):
    errors = [f"{list(error.path)}: {error.message}" for error in VALIDATOR.iter_errors(note)]
    assert not errors, errors


def test_normal_llm_output_becomes_draft_note(monkeypatch):
    fake_llm(monkeypatch, full_output(
        commitments=[item("견적서 이번 주 금요일까지 송부", "견적서는 이번 주 금요일까지 메일로 보내드리기로 함")],
        nextContact=[item("11월 첫 주 재방문", "11월 첫 주에 다시 뵙기로")],
    ))

    result = build_meeting_note(request_for())

    note = result.note
    assert_valid(note)
    assert note["status"] == "DRAFT" and note["generatedBy"] == "LLM" and note["llmModel"] == "fake-model"
    assert note["mode"] == "FULL"
    assert [i["text"] for i in note["fields"]["commitments"]] == ["견적서 이번 주 금요일까지 송부"]
    assert note["missingFields"] == ["discussion", "customerRequests", "concerns"]
    assert note["participants"] == [{"displayName": "홍길동 부장", "resolutionId": None, "personId": None}]
    assert (result.llm_provider, result.dropped_items) == ("ollama", [])


def test_items_without_evidence_in_source_are_dropped(monkeypatch):
    fake_llm(monkeypatch, full_output(
        concerns=[item("가격 부담", "가격이 너무 비싸다고 하심")],                    # 원문에 없는 근거
        commitments=[
            item("견적서 송부", "견적서는 이번 주 금요일까지 메일로 보내드리기로 함"),
            item("데모 진행", ""),                                                  # 근거 없음
        ],
        discussion=["문자열 항목"],                                                 # 형식 오류
    ))

    result = build_meeting_note(request_for())

    note = result.note
    assert_valid(note)
    assert note["fields"]["concerns"] == [] and "concerns" in note["missingFields"]
    assert [i["text"] for i in note["fields"]["commitments"]] == ["견적서 송부"]
    assert {(d["field"], d["reason"]) for d in result.dropped_items} == {
        ("concerns", "근거가 원문에 없음"),
        ("commitments", "text 또는 evidence 없음"),
        ("discussion", "항목 형식 오류"),
    }
    every_evidence = [i["evidence"] for name in FIELD_NAMES for i in note["fields"][name]]
    assert all(evidence in MEMO for evidence in every_evidence)


def test_discussion_item_repeating_another_field_is_dropped(monkeypatch):
    memo = "가상전자 미팅\n- 창고가 2곳으로 늘었음\n- 데이터 이전이 잘못될까 걱정하심"
    fake_llm(monkeypatch, full_output(
        discussion=[
            item("창고 2곳으로 증가", "창고가 2곳으로 늘었음"),
            item("데이터 이전 걱정", "데이터 이전이  잘못될까 걱정하심"),  # 공백만 다른 같은 근거
        ],
        concerns=[item("데이터 이전 우려", "데이터 이전이 잘못될까 걱정하심")],
    ))

    result = build_meeting_note(request_for(text=memo))

    assert [i["text"] for i in result.note["fields"]["discussion"]] == ["창고 2곳으로 증가"]
    assert [i["text"] for i in result.note["fields"]["concerns"]] == ["데이터 이전 우려"]
    assert [(d["field"], d["reason"]) for d in result.dropped_items] == [("discussion", "다른 문항과 같은 근거")]


def test_discussion_only_repeat_leaves_field_marked_missing(monkeypatch):
    memo = "가상전자 미팅\n- 데이터 이전이 잘못될까 걱정하심"
    evidence = "데이터 이전이 잘못될까 걱정하심"
    fake_llm(monkeypatch, full_output(discussion=[item("걱정", evidence)], concerns=[item("이전 우려", evidence)]))

    note = build_meeting_note(request_for(text=memo)).note

    assert_valid(note)
    assert note["fields"]["discussion"] == [] and "discussion" in note["missingFields"]


def test_evidence_with_different_spacing_is_stored_as_source_text(monkeypatch):
    fake_llm(monkeypatch, full_output(
        commitments=[item("견적서 송부", '"견적서는 이번 주  금요일까지\n메일로 보내드리기로 함"')],
    ))

    note = build_meeting_note(request_for()).note

    assert note["fields"]["commitments"][0]["evidence"] == "견적서는 이번 주 금요일까지 메일로 보내드리기로 함"


def test_evidence_with_joined_lines_or_outer_brackets_is_kept_as_source_text(monkeypatch):
    memo = "고객이 예산이 빠듯하다고 걱정함.\n[내가 할 일]\n- 11월 24일까지 후보 이력서 3부 송부"
    fake_llm(monkeypatch, full_output(
        concerns=[item("예산 우려", "[고객이 예산이 빠듯하다고 걱정함.]")],
        commitments=[item("이력서 송부", "[내가 할 일]- 11월 24일까지 후보 이력서 3부 송부")],
    ))

    result = build_meeting_note(request_for(text=memo))

    assert result.note["fields"]["concerns"][0]["evidence"] == "고객이 예산이 빠듯하다고 걱정함."
    assert result.note["fields"]["commitments"][0]["evidence"] == "[내가 할 일]\n- 11월 24일까지 후보 이력서 3부 송부"
    assert result.dropped_items == []


def test_evidence_with_different_characters_is_still_dropped(monkeypatch):
    memo = "[내가 할 일]\n- 11월 24일까지 후보 이력서 3부 송부"
    fake_llm(monkeypatch, full_output(commitments=[item("이력서 송부", "[내가 할 일]- 11월 25일까지 후보 이력서 3부 송부")]))

    result = build_meeting_note(request_for(text=memo))

    assert result.note["fields"]["commitments"] == []
    assert result.dropped_items[0]["reason"] == "근거가 원문에 없음"


@pytest.mark.parametrize("mode", ["FULL", "LIGHT"])
def test_llm_failure_returns_empty_note_with_all_fields_missing(monkeypatch, mode):
    def unavailable(request):
        raise LLMUnavailable("ollama: connection refused")

    monkeypatch.setattr(engine, "generate", unavailable)

    result = build_meeting_note(request_for(mode=mode, attendees=["홍길동 부장", "박가상 대리"]))

    note = result.note
    assert_valid(note)
    assert all(note["fields"][name] == [] for name in FIELD_NAMES)
    assert note["generatedBy"] == "RULE" and note["llmModel"] is None and note["status"] == "DRAFT"
    assert result.llm_provider == "rule" and "connection refused" in result.fallback_reason
    if mode == "FULL":
        assert note["missingFields"] == list(FIELD_NAMES)
    else:
        assert note["missingFields"] == [f"perPerson[{i}].{slot}" for i in range(2) for slot in PER_PERSON_FIELDS]


def test_participants_link_identity_resolutions():
    resolutions = json.loads((CONTRACTS_DIR / "examples" / "identity_resolution.example.json").read_text(encoding="utf-8"))
    request = request_for(attendees=["홍 부장", "박가상 대리"], identityResolutions=resolutions)

    participants = engine.link_participants(request)

    by_name = {p["displayName"]: p for p in participants}
    assert by_name["홍 부장"] == {"displayName": "홍 부장", "resolutionId": "ir_002", "personId": None}  # 후보 상태
    assert by_name["홍길동"]["personId"] == "p_001"  # 식별 결과에만 있는 사람도 참석자로
    assert [p["displayName"] for p in participants][:2] == ["홍 부장", "박가상 대리"]


def gold_echo(case):
    """정답 내용을 그대로 돌려주는 가짜 LLM. 엔진의 후처리가 정답을 망가뜨리지 않는지 본다."""
    gold = case["gold"]

    def respond(request):
        if request.schema_name == "meeting_note_light":
            people = [{key: person[key] for key in ("displayName", *PER_PERSON_FIELDS)} for person in gold["perPerson"]]
            return {"perPerson": people}
        return {name: gold["fields"][name] for name in FIELD_NAMES}

    return respond


def case_request(case):
    given = case["input"]
    return MinutesRequest(
        noteId=f"mn_eval_{case['caseId']}",
        sourceRefs=[{"sourceId": f"src_eval_{case['caseId']}", "sourceType": given["sourceType"]}],
        text=case["text"],
        occurredAt=given["occurredAt"],
        location=given["location"],
        attendees=given["attendees"],
    )


@pytest.mark.parametrize("case", CASES, ids=CASE_IDS)
def test_eval_cases_pass_schema_and_keep_gold_content(monkeypatch, case):
    fake_llm(monkeypatch, gold_echo(case))

    note = build_meeting_note(case_request(case)).note

    assert_valid(note)
    assert note["mode"] == case["gold"]["mode"]  # 모드는 규칙으로 판정
    assert note["missingFields"] == case["gold"]["missingFields"]
    assert is_perfect(score([case], {case["caseId"]: note}))


def test_mode_detection_by_per_person_lines():
    lines = "예시바이오 방문\n김예시 박사: 잘 쓰고 계심\n- 이예시 연구원: 첫 인사"
    assert detect_mode(lines, ["김예시 박사", "이예시 연구원"]) == "LIGHT"
    assert detect_mode("참석: 김예시 박사, 이예시 연구원\n김 박사님이 요청하심", ["김예시 박사", "이예시 연구원"]) == "FULL"
    assert detect_mode(lines, ["김예시 박사"]) == "FULL"


def test_light_mode_drops_people_not_in_attendees(monkeypatch):
    text = "층별 인사\n김예시 박사: 잘 쓰고 계심\n이예시 연구원: 첫 인사만 드림"
    fake_llm(monkeypatch, {"perPerson": [
        {"displayName": "김예시 박사", "status": item("잘 사용 중", "잘 쓰고 계심"), "request": None, "followUp": None},
        {"displayName": "최가상 팀장", "status": item("지어낸 사람", "첫 인사만 드림"), "request": None, "followUp": None},
    ]})

    result = build_meeting_note(request_for(text=text, attendees=["김예시 박사", "이예시 연구원"]))

    note = result.note
    assert_valid(note)
    assert [p["displayName"] for p in note["perPerson"]] == ["김예시 박사", "이예시 연구원"]
    assert note["perPerson"][1]["status"] is None
    assert "perPerson[1].status" in note["missingFields"]
    assert result.dropped_items[0]["reason"].startswith("만난 사람 목록에 없는 사람")


def test_light_mode_matches_llm_names_that_differ_only_by_title(monkeypatch):
    """메모에 "김예시 부장:"으로 적으면 LLM이 직함을 붙여 답한다. 만난 사람 "김예시"의 칸으로 받아야 한다."""
    text = "가상물류 층별 인사\n김예시 부장: 배차 시스템 잘 쓰고 계심. 연동 설명서 12월 8일까지 보내드리기로 함\n최샘플 대리: 첫 인사만 드림"
    fake_llm(monkeypatch, {"perPerson": [
        {"displayName": "김예시 부장", "status": item("배차 시스템 사용 중", "배차 시스템 잘 쓰고 계심."),
         "request": None, "followUp": item("연동 설명서 전달", "연동 설명서 12월 8일까지 보내드리기로 함")},
        {"displayName": "최샘플", "status": item("첫 인사", "첫 인사만 드림"), "request": None, "followUp": None},
    ]})

    result = build_meeting_note(request_for(text=text, attendees=["김예시", "최샘플 대리"]))

    note = result.note
    assert_valid(note)
    assert note["mode"] == "LIGHT"
    assert [p["displayName"] for p in note["perPerson"]] == ["김예시", "최샘플 대리"]  # 이름은 사용자가 적은 그대로
    assert note["perPerson"][0]["followUp"]["text"] == "연동 설명서 전달"
    assert note["perPerson"][1]["status"]["text"] == "첫 인사"
    assert result.dropped_items == []


def test_light_mode_does_not_guess_between_two_similar_names(monkeypatch):
    text = "층별 인사\n김예시 부장: 잘 쓰고 계심\n김예시 부장님 팀 이예시 연구원: 첫 인사만 드림"
    fake_llm(monkeypatch, {"perPerson": [
        {"displayName": "김예시 부장", "status": item("잘 사용 중", "잘 쓰고 계심"), "request": None, "followUp": None},
        {"displayName": "김예시 부장님", "status": item("첫 인사", "첫 인사만 드림"), "request": None, "followUp": None},
    ]})

    note = build_meeting_note(request_for(text=text, attendees=["김예시", "이예시 연구원"], mode="LIGHT")).note

    assert note["perPerson"][0]["status"] is None  # "김예시"로 시작하는 답이 둘이라 고르지 않는다


def test_attendee_info_is_not_a_commitment(monkeypatch):
    """참석자 안내가 약속에 들어가면 할 일로 만들어진다. 약속 표현이 없으면 discussion으로 옮긴다."""
    text = ("12월 14일 오후 3시에 온라인으로 데모 미팅 가능하실까요?\n저희 쪽 참석자는 저와 QA팀 오가상 대리 두 명입니다.\n"
            "참석자 명단은 이번 주 금요일까지 보내드리겠습니다.")
    fake_llm(monkeypatch, full_output(
        commitments=[item("참석자: 윤예시 과장, 오가상 대리 두 명 (고객 측)", "저희 쪽 참석자는 저와 QA팀 오가상 대리 두 명입니다."),
                     item("참석자 명단 금요일까지 송부 (고객 측)", "참석자 명단은 이번 주 금요일까지 보내드리겠습니다.")],
        nextContact=[item("12월 14일 오후 3시 온라인 데모 미팅", "12월 14일 오후 3시에 온라인으로 데모 미팅 가능하실까요?")],
    ))

    note = build_meeting_note(request_for(text=text)).note

    assert_valid(note)
    assert [entry["text"] for entry in note["fields"]["commitments"]] == ["참석자 명단 금요일까지 송부 (고객 측)"]
    assert note["fields"]["discussion"] == [
        {"text": "참석자: 윤예시 과장, 오가상 대리 두 명", "evidence": "저희 쪽 참석자는 저와 QA팀 오가상 대리 두 명입니다."}]


def test_email_source_drops_quote_and_signature(monkeypatch):
    mail = """부장님, 견적서 오늘 중으로 보내드리겠습니다.

--
가상솔루션 영업팀 김예시
> 견적서 언제 받을 수 있나요?
"""
    assert clean_email_body(mail) == "부장님, 견적서 오늘 중으로 보내드리겠습니다."
    reply = "네 확인했습니다.\n\n2026년 10월 14일 (수) 오후 3:00, 홍길동 <gildong@example.com>님이 작성:\n이전 메일 본문"
    assert clean_email_body(reply) == "네 확인했습니다."

    fake_llm(monkeypatch, full_output(customerRequests=[item("견적 일정 문의", "견적서 언제 받을 수 있나요?")]))
    result = build_meeting_note(request_for(text=mail, sourceRefs=[{"sourceId": "src_7", "sourceType": "EMAIL"}]))

    assert result.note["fields"]["customerRequests"] == []  # 인용된 이전 메일은 근거가 될 수 없다
    assert result.dropped_items[0]["reason"] == "근거가 원문에 없음"


def test_email_thread_is_cleaned_per_message(monkeypatch):
    """스레드는 메일마다 인용·서명을 따로 뺀다. 첫 메일의 인용 머리에서 끊겨 뒤 메일을 잃으면 안 된다 (B-5)."""
    thread = """------ 메일 1/2 · 2026-10-14 09:00 · 홍길동 ------
견적서 언제 받을 수 있을까요?
--
가상전자 홍길동
------ 메일 2/2 · 2026-10-14 10:00 · 김예시 ------
견적서는 금요일까지 보내드리겠습니다.

2026년 10월 14일 (화) 오전 9:00, 홍길동 <gildong@example.com>님이 작성:
> 견적서 언제 받을 수 있을까요?"""
    cleaned = prepare_source(thread, is_email=True)

    assert cleaned == (
        "------ 메일 1/2 · 2026-10-14 09:00 · 홍길동 ------\n\n견적서 언제 받을 수 있을까요?\n\n"
        "------ 메일 2/2 · 2026-10-14 10:00 · 김예시 ------\n\n견적서는 금요일까지 보내드리겠습니다."
    )
    assert "가상전자 홍길동" not in cleaned  # 서명
    assert prepare_source("메모\r\n둘째 줄", is_email=False) == "메모\n둘째 줄"

    fake_llm(monkeypatch, full_output(
        customerRequests=[item("견적 일정 문의", "견적서 언제 받을 수 있을까요?")],
        commitments=[item("견적서 금요일까지 송부", "견적서는 금요일까지 보내드리겠습니다.")],
    ))
    result = build_meeting_note(request_for(text=thread, sourceRefs=[
        {"sourceId": "src_1", "sourceType": "EMAIL"}, {"sourceId": "src_2", "sourceType": "EMAIL"},
    ]))

    assert [i["text"] for i in result.note["fields"]["customerRequests"]] == ["견적 일정 문의"]
    assert [i["text"] for i in result.note["fields"]["commitments"]] == ["견적서 금요일까지 송부"]
    assert [ref["sourceId"] for ref in result.note["sourceRefs"]] == ["src_1", "src_2"]


def test_route_returns_schema_valid_note(monkeypatch):
    from app.main import app

    calls = []
    fake_llm(monkeypatch, full_output(nextContact=[item("11월 첫 주 재방문", "11월 첫 주에 다시 뵙기로")]), calls)
    client = TestClient(app)

    response = client.post("/minutes", json={
        "sourceRefs": [{"sourceId": "src_101", "sourceType": "MEETING_NOTE"}],
        "text": MEMO,
        "attendees": ["홍길동 부장"],
    })

    assert response.status_code == 200
    body = response.json()
    assert_valid(body["meetingNote"])
    assert body["meetingNote"]["noteId"] == "mn_draft"
    assert (body["llmProvider"], body["llmModel"], body["droppedItems"]) == ("ollama", "fake-model", [])
    assert calls[0].task == "minutes" and "홍길동 부장" in calls[0].user

    assert client.post("/minutes", json={"sourceRefs": [{"sourceId": "src_1", "sourceType": "MEETING_NOTE"}],
                                         "text": "   "}).status_code == 400
    assert client.post("/minutes", json={"sourceRefs": [], "text": MEMO}).status_code == 422


# ---------- 메일 지시문 (재현율 개선) ----------

def test_email_uses_mail_prompt_and_memo_prompt_is_unchanged(monkeypatch):
    calls = []
    fake_llm(monkeypatch, full_output(), calls)

    build_meeting_note(request_for(text="견적서 언제 받을 수 있을까요?", attendees=["홍길동 부장"],
                                   sourceRefs=[{"sourceId": "src_7", "sourceType": "EMAIL"}]))
    build_meeting_note(request_for())

    mail, memo = calls
    assert mail.system == MAIL_FULL_SYSTEM_PROMPT
    assert "상대(고객 측): 홍길동 부장" in mail.user and "\n메일:\n" in mail.user
    assert memo.system == FULL_SYSTEM_PROMPT  # 메모는 지시문·입력 모양 그대로
    assert "만난 사람: 홍길동 부장" in memo.user and "\n메모:\n" in memo.user


def test_mail_prompt_example_quotes_its_own_text_and_not_eval_or_dev_mails():
    source = prepare_source(MAIL_EXAMPLE_TEXT, is_email=True)
    assert list(MAIL_EXAMPLE_OUTPUT) == list(FIELD_NAMES)
    for items in MAIL_EXAMPLE_OUTPUT.values():
        for item in items:
            assert item["evidence"] in source, item
    # 예시는 개발용·평가용 메일을 베끼지 않는다 (평가셋에 맞춘 튜닝 방지)
    other_texts = "\n".join(case["text"] for case in load_cases() + load_cases("dev"))
    example_lines = [line.strip() for line in MAIL_EXAMPLE_TEXT.splitlines() if not line.startswith("------")]
    assert not [line for line in example_lines if line and line in other_texts]
    assert "마예제" not in other_texts and "노가상" not in other_texts


# ---------- 긴 원문 ----------

def test_long_source_is_split_and_merged_without_losing_the_end(monkeypatch):
    lines = [f"{index}번째 안건으로 예시 화면 {index}번을 개선하기로 함" for index in range(400)]
    calls = []

    def answer(request):
        body = request.user.split("메모:\n", 1)[1].split("\n")
        return full_output(commitments=[item(body[-1], body[-1])])

    fake_llm(monkeypatch, answer, calls)
    result = build_meeting_note(request_for("\n".join(lines)))

    sent = [line for call in calls for line in call.user.split("메모:\n", 1)[1].split("\n")]
    assert len(calls) > 1 and sent == lines
    assert result.note["fields"]["commitments"][-1]["evidence"] == lines[-1]
    assert len(result.note["fields"]["commitments"]) == len(calls) and result.fallback_reason is None
    VALIDATOR.validate(result.note)


def test_failed_part_keeps_other_parts_and_says_so(monkeypatch):
    count = []

    def generate_once_failing(request):
        count.append(request)
        if len(count) == 2:
            raise LLMUnavailable("ollama: 시간 초과")
        line = request.user.split("\n")[-1]
        return LLMResponse(data=full_output(discussion=[item(line, line)]), provider="ollama", model="fake-model")

    monkeypatch.setattr(engine, "generate", generate_once_failing)
    result = build_meeting_note(request_for("\n".join(f"{index}번 예시 안건을 이야기함" for index in range(500))))
    assert result.note["generatedBy"] == "LLM" and len(result.note["fields"]["discussion"]) == len(count) - 1
    assert "나눠" in result.fallback_reason and "시간 초과" in result.fallback_reason


def test_parts_stop_before_the_backend_gives_up(monkeypatch):
    now = [0.0]

    def slow(request):
        now[0] += engine.LOCAL_TIMEOUT_SECONDS * 0.4
        return LLMResponse(data=full_output(), provider="ollama", model="fake-model")

    monkeypatch.setattr(engine, "generate", slow)
    answer = engine.ask_llm(["가", "나", "다", "라"], lambda part: part, clock=lambda: now[0])
    assert now[0] <= engine.LOCAL_TIMEOUT_SECONDS
    assert answer.reason.startswith("원문을 4부분으로 나눠 2부분만 정리함")


def test_split_source_keeps_mail_header_and_breaks_long_lines():
    header = "------ 메일 1/1 · 2026-10-14 15:00 · 홍길동 ------"
    text = header + "\n" + "예시 문장입니다. " * 300
    parts = split_source(text, 500)
    assert all(part.startswith(header) and len(part) <= 501 + len(header) for part in parts)
    squash = lambda value: "".join(value.split())
    assert squash("".join(part.replace(header, "") for part in parts)) == squash("예시 문장입니다. " * 300)
    assert split_source("짧은 메모\n\n두 줄", 500) == ["짧은 메모\n\n두 줄"]
    assert split_source("가" * 1200, 500) == ["가" * 500, "가" * 500, "가" * 200]
