"""사내 모델 서버(OpenAI 호환) 연결. 진짜 HTTP로 이 PC 안의 가짜 서버를 부른다."""
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from app.llm import router as router_module
from app.llm.base import LLMError, LLMRequest
from app.llm.server_provider import ServerProvider

REQUEST = LLMRequest(task="minutes", system="지시문", user="원문", json_schema={"type": "object"}, max_output_tokens=50)


@pytest.fixture
def server():
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            self.server.path = self.path
            self.server.auth = self.headers.get("Authorization")
            self.server.body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            status, answer = self.server.reply
            body = json.dumps(answer, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    httpd = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield httpd
    httpd.shutdown()
    httpd.server_close()


def provider(server, **kwargs):
    values = {"base_url": f"http://127.0.0.1:{server.server_port}/v1/", "api_key": "", "model": "main-model",
              "minutes_model": "", "timeout_seconds": 5, "json_mode": True, "extra_body": {}, **kwargs}
    return ServerProvider(**values)


def answer(content):
    return 200, {"choices": [{"message": {"content": content}}], "usage": {"prompt_tokens": 12, "completion_tokens": 3}}


def test_calls_chat_completions_and_reads_json(server):
    server.reply = answer('{"discussion": []}')
    response = provider(server).generate(REQUEST)
    assert response.data == {"discussion": []}
    assert (response.provider, response.model, response.input_tokens, response.output_tokens) == ("server", "main-model", 12, 3)
    assert server.path == "/v1/chat/completions" and server.auth is None
    assert [m["role"] for m in server.body["messages"]] == ["system", "user"]
    assert server.body["response_format"] == {"type": "json_object"} and server.body["max_tokens"] == 50


def test_optional_settings_are_applied(server):
    server.reply = answer("<think>생각</think>\n{}")
    extra = {"chat_template_kwargs": {"enable_thinking": False}}
    response = provider(server, api_key="fake-key", minutes_model="minutes-model", json_mode=False, extra_body=extra).generate(REQUEST)
    assert response.data == {} and response.model == "minutes-model"
    assert server.auth == "Bearer fake-key"
    assert "response_format" not in server.body and server.body["chat_template_kwargs"] == {"enable_thinking": False}


@pytest.mark.parametrize("reply", [(400, {"error": "model not found"}), (200, {"choices": []}), answer(""), answer("<think>끝없는 생각</think>"), answer("JSON 아님")])
def test_bad_answers_become_llm_errors(server, reply):
    server.reply = reply
    with pytest.raises(LLMError) as error:
        provider(server).generate(REQUEST)
    if reply[0] == 400:
        assert "model not found" in str(error.value)


def test_missing_address_is_reported_without_calling():
    with pytest.raises(LLMError, match="MODEL_SERVER_URL"):
        ServerProvider(base_url="", model="").generate(REQUEST)


def test_server_setting_replaces_ollama_everywhere(monkeypatch):
    monkeypatch.setattr(router_module, "LLM_PROVIDER", "server")
    assert [p.name for p in router_module.build_default_router().providers] == ["server"]
    assert router_module.local_provider(timeout_seconds=7).timeout_seconds == 7
