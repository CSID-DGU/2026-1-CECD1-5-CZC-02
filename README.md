# SalesBreeze

영업 담당자가 고객을 만나거나 메일을 주고받으면, AI가 **상대를 찾고 → 회의록을 쓰고 → 할 일을 뽑고 → 다음 만남을 준비해 주는** 사내용 웹 프로그램입니다. AI는 제안만 하고, 확정은 사람이 합니다.

- **설치·사용·관리·모델 교체 방법은 모두 [사용자 매뉴얼](docs/user-manual.md)에 있습니다.**
- AI는 회사 안의 컴퓨터에서 돕니다(Ollama 또는 사내 모델 서버). 기본 설정에서는 메모·메일·이력서가 외부 AI 서비스로 나가지 않습니다.

## 할 수 있는 일

| 기능 | 내용 |
| --- | --- |
| 미팅 기록 | 메모나 메일을 5칸 회의록(논의·고객 요청·우려·약속·다음 접촉)으로 정리하고 항목마다 원문 근거를 붙입니다 |
| 할 일 | 약속에서 무엇을·언제까지를 뽑아 종류를 나누고, 하나씩 확정합니다 |
| 사람 | 고객별 미팅 이력·약속을 모으고, 이름이 같은 사람은 자동으로 합치지 않고 후보로 보여 줍니다 |
| 미팅 준비 | 지난 요지·남은 약속·확인할 내용을 출처와 함께 모읍니다 |
| 연락이 뜸한 고객 | 1개월 넘게 미팅 기록이 없으면 담당자에게, 3개월이면 대표·본부장 등 등록한 사람에게도 알립니다 (기간·받는 사람 변경 가능) |
| 인력 | 이력서(.docx)를 정리해 후보를 만들고, 고객 요청에 맞는 후보를 추천합니다 |
| 메일함 (선택) | Gmail을 연결하면 영업 메일에서 일정을 뽑고, 승인한 일정을 Google 캘린더에 등록합니다 |

## 빠른 시작 (Windows)

JDK 17 또는 21, Node.js 22, Python 3.11 이상, MySQL 8, [Ollama](https://ollama.com)를 설치한 뒤 이 폴더에서 **`start.cmd`를 두 번 누릅니다.** 처음에는 MySQL 비밀번호를 묻고, 설정 파일 생성·설치·빌드·모델 내려받기까지 한 다음 <http://localhost:8080>을 엽니다.

| 파일 | 하는 일 |
| --- | --- |
| `start.cmd` | 켜기 (새 버전을 받은 뒤에는 `start.cmd -Rebuild`) |
| `stop.cmd` | 끄기 |
| `backup.cmd` | DB와 설정을 `backups` 폴더에 복사 |
| `.env` | 설정 파일. 처음 켤 때 `.env.example`로 만들어집니다. 비밀번호와 키가 들어 있으니 공유하지 않습니다 |

Linux에서 직접 켜는 방법과 자세한 설명은 [매뉴얼 2장](docs/user-manual.md#2-설치)을 봅니다.

## 구성

```
브라우저 ──▶ 백엔드 8080 (Spring Boot · 화면도 함께 제공) ──▶ AI 모듈 8000 (FastAPI) ──▶ Ollama 또는 사내 모델 서버
                     │
                     └─▶ MySQL 8
```

| 폴더 | 내용 |
| --- | --- |
| `backend/` | 로그인·저장·흐름 연결 (Java 17, Spring Boot, JPA) |
| `frontend/` | 화면 (React, Vite, Tailwind) |
| `ai-module/` | 회의록·할 일·상대 식별·이력서·메일 분석 엔진과 모델 평가 도구 (Python, FastAPI) |
| `contracts/` | 모듈 사이 데이터 형식 (JSON Schema + 가짜 샘플) |
| `docs/` | [사용자 매뉴얼](docs/user-manual.md) · [API](docs/api-spec.md) · [DB](docs/db-design.md) · [설계 결정](docs/project/decisions.md) · [할 일 종류](docs/project/task-types.md) · [메일플러그 연결 검토](docs/project/mailplug.md) |

코드를 고치기 전에 [AGENTS.md](AGENTS.md)의 규칙을 먼저 읽어 주세요.

## 테스트

```powershell
cd ai-module; .\.venv\Scripts\python.exe -m pip install -r requirements-test.txt; .\.venv\Scripts\python.exe -m pytest tests app
cd backend; .\gradlew.bat test --tests "*Test"
cd frontend; npm run lint; npm test; npm run build
```

모두 MySQL·네트워크·모델 없이 돌고, PR을 올리면 GitHub Actions가 같은 검사를 합니다.

---

동국대학교 2026 종합설계 팀 컴쫀쿠(송하경·유혜림·이민재·조현우)가 협력 기업 (주)님버스테크와 함께 만들었습니다. 학교 제출본은 태그 [`capstone-final-2026-12-16`](../../tree/capstone-final-2026-12-16)에 그대로 있습니다.
