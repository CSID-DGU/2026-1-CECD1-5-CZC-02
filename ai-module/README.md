# AI 모듈

메모·메일·이력서를 정리하는 FastAPI 서버다. 저장은 하지 않고 백엔드가 준 내용을 정리해 돌려준다. 규칙으로 되는 것(날짜·금액·기한·확정 판단)은 규칙으로 하고, 문장을 이해해야 하는 것만 모델에 맡긴다.

- 설치·모델 교체·설정값: [매뉴얼](../docs/user-manual.md)
- API 목록: [docs/api-spec.md](../docs/api-spec.md), 형식은 켠 뒤 `http://localhost:8000/docs`

## 구조

```text
app/
  main.py        앱 시작, /health, /settings(지금 쓰는 모델)
  config.py      환경변수 (프로젝트 폴더의 .env를 읽는다)
  llm/           모델 호출 (Ollama · OpenAI 호환 사내 서버 · OpenAI). 어디서나 router를 거친다
  minutes/       메모·메일 → 회의록. prompts.py 지시문, preprocess.py 서명 제거·긴 글 나누기, engine.py 근거 대조
  tasks/         회의록 → 할 일 (README.md)
  identity/      참석자 → 인물 후보 (README.md)
  resumes/       이력서(.docx) → 인력 정보. 표는 규칙, 줄글만 모델
  services/      메일 분석·답장 초안. 규칙 결과에 모델이 의미 필드 6개만 보정
eval/            정답이 있는 가짜 평가 자료와 채점 도구 (MODELS.md)
tests/           단위 테스트 (네트워크·모델 없음)
```

## 모델을 부르는 방식

| 작업 | 모델 설정 (Ollama) | 모델이 답하지 못하면 |
| --- | --- | --- |
| 회의록 | `OLLAMA_MODEL_MINUTES` | 빈 초안과 이유 |
| 이력서의 줄글 | `OLLAMA_MODEL_RESUME` (비우면 회의록 모델) | 규칙으로 읽은 것만 |
| 할 일 종류 (규칙이 모를 때만) | `OLLAMA_MODEL_TASK_TYPE` (비우면 회의록 모델) | "해당 없음" |
| 메일 분석·답장 초안 | `OLLAMA_MODEL` | 규칙 결과·정해진 문장 틀 |

`LLM_PROVIDER=server`면 같은 작업을 `MODEL_SERVER_MODEL`(회의록 계열은 `MODEL_SERVER_MODEL_MINUTES`)로 부른다. 이력서는 `LLM_PROVIDER=openai`여도 사내 모델만 쓴다.

## 테스트·평가 (ai-module 폴더에서)

```bash
python -m pip install -r requirements-test.txt
python -m pytest tests app               # 네트워크·모델 없이
python -m eval.minutes.run               # 회의록 점수 (지금 .env의 모델로, 20건)
python -m eval.run_eval --engine ollama  # 메일 분석 점수 (지금 .env의 모델로, 21통)
```
