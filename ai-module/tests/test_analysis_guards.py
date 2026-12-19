"""메일 분석에서 지어낸 값이 나가지 않게 막는 규칙. 네트워크·LLM 없이 돈다.

- LLM이 낸 고객사·사람 이름은 메일 원문(또는 같은 발신자의 이전 분석)에 있을 때만 받는다.
- 인사말의 회사명은 부서나 직함이 함께 적힌 경우만 뽑는다.
- 업무 외 메일(결제·배송 알림)의 금액은 거래 금액으로 뽑지 않는다.
"""
import asyncio
import json
from pathlib import Path

from app.schemas.models import AnalysisResultSchema
from app.schemas.request import MessageItem
from app.services.analyzer import NON_BUSINESS_SUMMARY, analyze_message, extract_customer, merge_llm_patch
from app.services.llm_analysis import ANALYSIS_SYSTEM_PROMPT

DATASET = Path(__file__).resolve().parents[1] / "eval" / "dataset.jsonl"
CANCEL_MAIL = "데모 미팅 취소 요청드립니다 안녕하세요, 정가상입니다. 예정했던 데모 미팅을 부득이 취소해야 할 것 같습니다."


def rule_result(**overrides) -> AnalysisResultSchema:
    base = dict(
        summary="요약", customer_name=None, contact_person=None, product_name=None, attendees=[], amount=None,
        activity_type="EMAIL", action_type="UNKNOWN", action_reason="근거", business_type="SALES_ACTIVITY",
        business_relevance_score=0.9, business_reason="근거", todo_required=False, todo_content=None,
        schedule=None, confidence=0.85,
    )
    return AnalysisResultSchema(**{**base, **overrides})


def test_greeting_company_needs_department_or_title():
    assert extract_customer("안녕하세요. 가상정밀 생산기술팀 이샘플 책임입니다. 문의드립니다.") == "가상정밀"
    assert extract_customer("안녕하세요, 가상물류 김예시 부장입니다.") == "가상물류"
    # 회사가 적혀 있지 않으면 사람 이름·부서·꾸미는 말을 회사로 뽑지 않는다
    assert extract_customer("안녕하세요, 이샘플입니다. 자료 잘 받았습니다.") is None
    assert extract_customer("안녕하세요. 김예시 부장입니다.") is None
    assert extract_customer("안녕하세요. 영업팀 김예시 대리입니다.") is None
    assert extract_customer("안녕하세요. 문의드렸던 김예시 대리입니다.") is None
    assert extract_customer("김예시 부장님, 안녕하세요. 노가상입니다. 요청하신 자료 드립니다.") is None


def test_llm_customer_not_in_mail_is_ignored():
    # 메일에 회사명이 없는데 LLM이 지시문 예시의 회사를 그대로 낸 경우
    merged = merge_llm_patch(rule_result(), {"customerName": "보기상사", "contactName": "정가상", "attendees": ["정가상"]}, CANCEL_MAIL)
    assert merged.customer_name is None
    assert merged.contact_person == "정가상"


def test_llm_customer_falls_back_to_rule_result_and_accepts_sender_history():
    remembered = rule_result(customer_name="예시소프트")  # 규칙 결과에는 같은 발신자의 이전 고객사가 들어온다
    assert merge_llm_patch(remembered, {"customerName": "보기상사"}, CANCEL_MAIL).customer_name == "예시소프트"
    merged = merge_llm_patch(rule_result(), {"customerName": "예시소프트"}, CANCEL_MAIL, known_customer_names=["예시소프트"])
    assert merged.customer_name == "예시소프트"


def test_llm_customer_that_is_a_person_name_is_ignored():
    merged = merge_llm_patch(rule_result(), {"customerName": "정가상", "contactName": "정가상"}, CANCEL_MAIL)
    assert merged.customer_name is None


def test_llm_names_not_in_mail_are_dropped_from_attendees():
    merged = merge_llm_patch(rule_result(), {"attendees": ["정가상", "나보기"], "contactName": "나보기"}, CANCEL_MAIL)
    assert merged.attendees == ["정가상"]
    assert merged.contact_person == "정가상"


def test_merge_without_source_text_keeps_llm_values():
    assert merge_llm_patch(rule_result(), {"customerName": "보기상사"}).customer_name == "보기상사"


def test_non_business_mail_has_no_amount():
    text = "[예시페이] 결제 완료 안내 카페 아메리카노 4,500원 결제가 완료되었습니다. 상세 내역은 앱에서 확인하실 수 있습니다."
    result = asyncio.run(analyze_message(
        text, [MessageItem(senderEmail="noreply@yesipay.example", content=text)], analysis_mode="rule"))
    assert result.business_type == "NON_BUSINESS"
    assert result.amount is None
    assert result.summary == NON_BUSINESS_SUMMARY


def test_sales_mail_keeps_amount():
    text = "안녕하세요. 예시소프트 IT구매팀 정가상 팀장입니다. 재고관리 솔루션 예상 예산은 3,000만원 정도입니다. 견적 부탁드립니다."
    result = asyncio.run(analyze_message(
        text, [MessageItem(senderEmail="gasang.jung@yesisoft.example", content=text)], analysis_mode="rule"))
    assert result.business_type == "SALES_ACTIVITY"
    assert result.amount == 30_000_000
    assert result.customer_name == "예시소프트"


def test_prompt_examples_do_not_reuse_eval_names():
    """지시문 예시의 이름이 평가셋 정답과 같으면 LLM이 베껴도 정답으로 채점된다."""
    names = set()
    for line in DATASET.read_text(encoding="utf-8").splitlines():
        if line.strip():
            gold = json.loads(line).get("gold", {})
            names.update(str(gold.get(key)) for key in ("customerName", "contactName") if gold.get(key))
    assert names, "평가셋에서 이름을 읽지 못했다"
    assert not [name for name in names if name in ANALYSIS_SYSTEM_PROMPT]
