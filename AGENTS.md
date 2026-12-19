# AGENTS.md

SalesBreeze(영업 활동 자동화) 코드를 고치는 사람과 AI 도구가 **작업 전에 읽는** 공통 규칙이다.

## 먼저 읽을 것

| 상황 | 읽을 파일 |
| --- | --- |
| 무엇을 하는 프로그램인지, 설치·설정·사용 | `docs/user-manual.md` |
| 왜 이렇게 만들었는지 (다른 문서와 충돌하면 이것이 우선) | `docs/project/decisions.md` |
| API·DB | `docs/api-spec.md`, `docs/db-design.md` |
| 모듈 사이 데이터 형식 | `contracts/README.md`, `contracts/*.schema.json` |
| 할 일 종류를 나누는 기준 | `docs/project/task-types.md` |
| 모델을 바꾸고 점수를 재는 방법 | `docs/user-manual.md` 5장, `ai-module/eval/MODELS.md` |

## 구조

- `backend/` Spring Boot · JPA · MySQL · JWT. 패키지는 `com.salesmap.backend.<도메인>` (처음 이름이 남아 있다)
- `ai-module/` FastAPI. 엔진은 `app/<도메인>/`, 모델 호출은 `app/llm/`, 평가는 `eval/`
- `frontend/` React · Vite · Tailwind. 빌드한 화면은 백엔드가 같은 주소에서 내보낸다
- `contracts/` 모듈 사이 데이터 형식 (JSON Schema + 가짜 샘플)

## 반드시 지킬 규칙

1. **코드·테스트·샘플·프롬프트에 실제 고객·인물 데이터를 넣지 않는다.** 실제 사람·회사처럼 보이는 이름도 만들지 않는다. 키·비밀번호·`.env`·`backups`·`logs`는 커밋하지 않는다.
2. **AI 결과를 자동 확정하지 않는다.** 인물 병합, 회의록·할 일 확정은 사람 확인을 거친다. **고객에게 나가는 메일·메시지는 자동으로 보내지 않는다.** 자동으로 나가는 것은 관리자가 등록한 사내 주소로 가는 미접촉 알림뿐이다 (D-036).
3. **모르는 값은 추측하지 않는다.** `null` 또는 빈 배열로 두고 표시한다. 뽑아낸 내용에는 원문 근거(`evidence`)를 붙인다.
4. **규칙으로 되는 것에 LLM을 쓰지 않는다.** 날짜 계산, 상태 변경, 기한 판정은 규칙 코드로.
5. **AI가 제안한 값을 사람이 고치는 화면을 만들면 수정 기록(revision)을 남긴다.** 형식은 `contracts/revision.schema.json`.
6. **알림을 늘리는 기능은 하루 1회 묶음을 기본값으로** 만든다.
7. **외부·유료 AI를 호출하는 설정을 기본값으로 켜지 않는다.** 이력서는 어떤 설정에서도 사내 모델만 쓴다. 테스트는 네트워크 없이 돌아야 한다.

## 데이터 형식(contracts)

모듈 사이에 주고받는 데이터는 `contracts/`의 스키마를 따른다. 필드를 바꾸려면 스키마·샘플·백엔드·AI 모듈·화면을 한 번에 고치고 `cd ai-module && python -m pytest tests/test_contracts.py`로 확인한다.

## 코드 스타일

- 주변 코드의 이름·주석 밀도·구조를 따른다. 백엔드 JSON은 camelCase, 파이썬 내부는 snake_case.
- 파이썬에서 파일을 읽고 쓸 때는 `encoding="utf-8"`을 붙인다 (한국어 Windows 기본 인코딩은 cp949).
- 새 설정은 환경변수로 받고 `.env.example`과 매뉴얼의 "설정값 모음"에 함께 적는다.
- 커밋 메시지: `feat(ai): …`, `fix(backend): …`, `docs: …`
- 브랜치: `s2/<a|b|c|d|common>-<영어-소문자-주제>`. 이 저장소의 자동 검사가 확인한다. 다른 저장소로 옮기면 `.github/workflows/ci.yml`의 `branch-name` 작업을 지우거나 바꾼다.

## 테스트

```bash
cd ai-module && python -m pytest tests app
cd backend && ./gradlew test --tests "*Test"
cd frontend && npm run lint && npm test && npm run build
```

백엔드 단위 테스트 클래스 이름은 `...Test`로 끝내고 MySQL 없이 돌게 만든다. `...Tests`로 끝나는 것은 실제 MySQL이 필요해 위 명령에서 빠진다. 끝났다고 말하기 전에 관련 테스트를 실행하고 결과를 그대로 보고한다.
