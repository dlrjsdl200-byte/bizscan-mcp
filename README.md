# bizscan-mcp

**BizScan** — 한국 사업자 확인 MCP. 사업자등록번호 또는 상호로 휴폐업·과세유형(국세청 실시간), 상호·대표자명·지역, 식품안심업소 지정을 확인합니다.

Korean business verification for AI agents: live National Tax Service open/closed status, business-name search, and food-safety designation — with per-field `state`, source and as-of date so agents never read "no record" as "safe".

## 연결 (권장: 원격 주소)

원격 MCP를 넣을 수 있는 앱은 이 패키지 없이 주소만 등록하세요. 첫 사용 때 BizScan 로그인 창이 뜹니다 (무료 가입, 월 1,000 크레딧).

```
https://api.bizscan.kr/mcp
```

```bash
claude mcp add --transport http bizscan https://api.bizscan.kr/mcp   # Claude Code
codex mcp add bizscan --url https://api.bizscan.kr/mcp               # Codex CLI
npx add-mcp https://api.bizscan.kr/mcp                               # 여러 에이전트에 한 번에
```

## 이 패키지 (stdio 다리)

명령 실행형(stdio) MCP만 지원하는 앱용입니다. 내 PC에서 돌아가므로 키가 없어도 내 IP 기준 하루 10건까지 쓸 수 있습니다.

```json
{
  "mcpServers": {
    "bizscan": {
      "command": "npx",
      "args": ["-y", "bizscan-mcp"],
      "env": { "BIZSCAN_API_KEY": "bscan_live_... (선택)" }
    }
  }
}
```

| 환경 변수 | 뜻 |
|---|---|
| `BIZSCAN_API_KEY` | 선택. 무료 키(월 1,000 크레딧: 상태조회 1, 통합 요약 5) — https://www.bizscan.kr/dashboard 에서 발급 |
| `BIZSCAN_MCP_URL` | 선택. 기본 `https://www.bizscan.kr/api/mcp` |

의존성이 없는 작은 다리입니다. 메시지를 BizScan 원격 서버로 그대로 보내고 받은 응답을 돌려줄 뿐, 키를 저장하거나 출력하지 않습니다.

## 도구 (모두 읽기 전용)

| 도구 | 입력 | 하는 일 |
|---|---|---|
| `check_business_status` | `biznos` (최대 100) | 국세청 실시간 휴폐업·과세유형 |
| `find_business` | `name`, `region?` | 상호로 사업자 후보 찾기 (일치 근거·신뢰도·휴폐업) |
| `get_business_report` | `bizno` | 통합 리포트 (항목별 state·출처·기준일·주의 문구) |
| `match_representative` | `bizno`, `name` | 대표자명이 맞는지 예/아니오 (이름 자체는 돌려주지 않음) |

`state`가 `no_record`이면 "BizScan 데이터에 기록 없음"이지 "문제 없음"이 아닙니다. 결과는 공공데이터 기반 참고 정보이며 법적 효력이 없습니다.

## 링크

- 시작 가이드: https://www.bizscan.kr/docs/guide
- AI용 요약: https://www.bizscan.kr/llms.txt
- 공식 MCP Registry: `kr.bizscan/bizscan`
- 문의: support@bizscan.kr — 운영 비케이랩(BKLab)
