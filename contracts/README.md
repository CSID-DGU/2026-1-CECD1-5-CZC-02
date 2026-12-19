# contracts — 모듈 사이 데이터 형식

AI 모듈·백엔드·화면이 주고받는 데이터의 **기준**입니다. 저장하기 전과 받은 뒤에 이 형식으로 검사합니다.

```
상대 식별 ──identity_resolution──▶ 회의록 ──meeting_note──▶ 할 일 ──task──▶ 일정·브리핑
     │ person (인물 대장)
     └──────────── 확인 화면 ──revision (사람이 고친 기록)
```

| 파일 | 한 줄 설명 |
| --- | --- |
| `person.schema.json` | 인물 대장 한 명 |
| `identity_resolution.schema.json` | 인물 언급 하나의 식별 결과. 확정 / 후보(최대 3) / 신규 |
| `meeting_note.schema.json` | 표준 회의록. 모든 항목에 원문 근거, 모르는 칸은 비워 두고 표시 |
| `task.schema.json` | 할 일 (무엇을·언제까지·누가 + 11가지 종류) |
| `revision.schema.json` | 사람이 확인·수정한 기록 |
| `resume_profile.schema.json` | 이력서 정리 결과 (인력) |

`examples/`에는 형식마다 가짜 샘플이 있습니다.

## 공통 규칙

- 키 이름은 **camelCase** (백엔드 API와 같음)
- ID는 접두어 + 문자열: `p_` 인물, `ir_` 식별 결과, `mn_` 회의록, `t_` 할 일, `rv_` 수정 기록, `src_` 원본
  - DB에 저장된 것은 **접두어 + DB 숫자 PK** (예: person PK 17 → `p_17`, source PK 101 → `src_101`). 받는 쪽은 접두어를 떼면 PK
  - DB에 넣기 전 가짜 데이터·샘플은 임의 번호 (`p_001`)
- 날짜 `YYYY-MM-DD`, 시각 `YYYY-MM-DDTHH:mm:ss` (KST, 시간대 표기 없음. `+09:00` 붙이지 않음)
- 모르는 값은 **추측하지 말고 `null`** (배열이면 빈 배열)
- 내용을 뽑은 항목에는 **근거 원문(`evidence`)을 그대로** 붙인다
- 레포에 들어가는 데이터는 **전부 가짜**. 실제 사람·회사처럼 보이는 이름도 피한다

## 바꾸고 싶을 때

1. 스키마와 `examples/` 샘플을 같이 고치고 `docs/project/decisions.md`에 이유를 적습니다.
2. 그 형식을 쓰는 백엔드·AI 모듈·화면을 같은 PR에서 고칩니다.
3. 검사: `cd ai-module && python -m pytest tests/test_contracts.py`
