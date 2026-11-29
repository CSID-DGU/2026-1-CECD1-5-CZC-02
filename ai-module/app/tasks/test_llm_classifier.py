from unittest.mock import Mock, patch

import pytest

from app.llm.base import LLMError
from .engine import extract_tasks, CONTRACTS, _validator
from .llm_classifier import request_suggester, suggest_task_type
import json


@pytest.mark.parametrize('data, expected', [
    ({'taskType': 'MEETING_PREP'}, 'MEETING_PREP'),
    ({'taskType': 'NONE'}, 'NONE'), ({'taskType': 'unknown'}, 'NONE'),
    ({'taskType': ['MEETING_PREP']}, 'NONE'), (None, 'NONE'),
    ({'taskType': 'MEETING_PREP', 'extra': True}, 'NONE'),
])
def test_strict_output_and_local_model(data, expected):
    with patch('app.tasks.llm_classifier.OllamaProvider') as provider:
        provider.return_value.generate.return_value.data = data
        assert suggest_task_type('가상 업무') == expected
        assert provider.call_args.kwargs['task_models'] == {'task_type': 'gemma4:e4b'}
        assert provider.call_args.kwargs['task_think'] == {'task_type': False}
        assert provider.call_args.kwargs['timeout_seconds'] == 90


def test_unavailable_keeps_none():
    with patch('app.tasks.llm_classifier.OllamaProvider') as provider:
        provider.return_value.generate.side_effect = LLMError('offline')
        assert suggest_task_type('가상 업무') == 'NONE'


def test_request_stops_asking_after_first_failure():
    with patch('app.tasks.llm_classifier.OllamaProvider') as provider:
        generate = provider.return_value.generate
        generate.side_effect = LLMError('timeout')
        suggest = request_suggester()
        assert [suggest('가상 업무 1'), suggest('가상 업무 2')] == ['NONE', 'NONE']
        assert generate.call_count == 1
        generate.side_effect = None
        generate.return_value.data = {'taskType': 'VISIT_PREP'}
        assert request_suggester()('가상 업무 3') == 'VISIT_PREP'  # 다음 요청은 다시 시도한다


def test_request_keeps_asking_after_none():
    with patch('app.tasks.llm_classifier.OllamaProvider') as provider:
        generate = provider.return_value.generate
        generate.return_value.data = {'taskType': 'NONE'}
        suggest = request_suggester()
        suggest('가상 업무 1'), suggest('가상 업무 2')
        assert generate.call_count == 2


def test_only_rule_none_calls_llm_and_preserves_contract():
    note = json.loads((CONTRACTS / 'examples/meeting_note.example.json').read_text(encoding='utf-8'))
    suggestion = Mock(return_value='MEETING_PREP')
    tasks = extract_tasks(note, assignee='user_demo', type_suggester=suggestion)
    suggestion.assert_not_called()  # 규칙 일치 및 고객 측 약속은 호출하지 않음
    note['fields']['nextContact'] = [{'text': '가상 대상과 일정 조율', 'evidence': '가상 대상과 일정 조율'}]
    tasks = extract_tasks(note, type_suggester=suggestion)
    suggestion.assert_called_once_with('가상 대상과 일정 조율')
    assert tasks[-1]['taskTypeSource'] == 'LLM'
    assert tasks[-1]['status'] == 'DRAFT'
    for task in tasks:
        _validator('task').validate(task)


@pytest.mark.parametrize('text, expected', [
    ('12월 7일 오전 10시 온라인 회의', 'MEETING_PREP'), ('다음 주 화상 미팅', 'MEETING_PREP'),
    ('12월 7일 통화', 'NONE'), ('다음 주 메일로 연락', 'NONE'), ('사내 회의 후 연락', 'NONE'),
    ('12월 4일 물류센터 현장 방문', 'VISIT_PREP'),
])
def test_next_contact_meeting_is_customer_meeting(text, expected):
    note = json.loads((CONTRACTS / 'examples/meeting_note.example.json').read_text(encoding='utf-8'))
    note['fields']['commitments'] = [{'text': text, 'evidence': '약속 문항의 같은 문장'}]
    note['fields']['nextContact'] = [{'text': text, 'evidence': text}]
    commitment, contact = extract_tasks(note, type_suggester=Mock(return_value='NONE'))
    assert contact['taskType'] == expected
    assert contact['taskTypeSource'] == 'RULE'
    # 약속 문항은 대상을 추측하지 않고 기존 규칙 그대로 둔다
    assert commitment['taskType'] == ('VISIT_PREP' if expected == 'VISIT_PREP' else 'NONE')


def test_same_sentence_in_both_fields_stays_one_task():
    note = json.loads((CONTRACTS / 'examples/meeting_note.example.json').read_text(encoding='utf-8'))
    same = {'text': '12월 7일 온라인 회의', 'evidence': '12월 7일 온라인 회의를 하기로 함'}
    note['fields']['commitments'], note['fields']['nextContact'] = [same], [dict(same)]
    assert len(extract_tasks(note)) == 1
