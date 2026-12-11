function cleanVerificationText(value) {
  return String(value || "")
    .replace(/\(\s*\[([^\]]+)\]\(https?:\/\/[^\s)]+\)\s*\)/gi, "")
    .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/gi, "$1")
    .replace(/\(\s*https?:\/\/[^\s)]+\s*\)/gi, "")
    .replace(/https?:\/\/[^\s<>"')]+/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function getOutputText(data) {
  if (
    typeof data.output_text === "string" &&
    data.output_text.trim()
  ) {
    return data.output_text.trim();
  }

  let text = "";

  if (Array.isArray(data.output)) {
    for (const item of data.output) {
      if (!Array.isArray(item.content)) continue;

      for (const part of item.content) {
        if (
          part.type === "output_text" &&
          typeof part.text === "string"
        ) {
          text += part.text;
        }
      }
    }
  }

  return text.trim();
}


export default async function handler(req, res) {

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");

    return res.status(405).json({
      error: "POST 요청만 사용할 수 있어요."
    });
  }


  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "OPENAI_API_KEY 환경변수를 찾지 못했어요."
    });
  }

const {
  title = "",
  point = "",
  html = "",
  source_url = "",
  source_name = "",
  mode = "full",
  recheck_items = []
} = req.body || {};



  if (!title.trim()) {
    return res.status(400).json({
      error: "제목이 필요해요."
    });
  }


  if (!html.trim()) {
    return res.status(400).json({
      error: "검증할 글이 없어요."
    });
  }


  const today = new Date().toLocaleDateString(
    "ko-KR",
    {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }
  );

const isRecheck =
  mode === "recheck" &&
  Array.isArray(recheck_items) &&
  recheck_items.length > 0;

const recheckInstruction = isRecheck
  ? `
[재검증 모드 - 매우 중요]

이번 요청은 새로운 팩트체크가 아니다.

아래 항목은 이전 전체 검증에서
이미 문제가 발견되어 수정한 항목이다.

${JSON.stringify(recheck_items, null, 2)}

반드시 위 항목만 다시 확인한다.


규칙:

1. 새로운 검증 항목을 추가하지 않는다.

2. 이전에 문제가 없었던 문장을 새로 검사하지 않는다.

3. 이전 검증에서 문제가 된 사실만 다시 확인한다.

4. 현재 제목과 HTML에서 해당 사실이
   어떻게 수정되었는지 확인한다.

5. 공식 자료에서 직접 확인되거나,
   관련 공식 자료를 종합하여 사실이 확인되면
   verified로 판정한다.

6. 기존의 잘못된 주장이 완전히 제거되었고
   제목과 본문에 동일한 오류가 남아 있지 않다면
   verified로 판정한다.
   단, evidence에는 해당 주장이 제거되었다고 명시한다.

7. 여전히 근거가 부족한 사실은
   needs_check로 판정한다.

8. 공식 자료와 명백하게 다른 사실이 남아 있다면
   incorrect로 판정한다.

9. 공식 자료와 표현이 완전히 같지 않다는 이유만으로
   needs_check를 반복하지 않는다.

10. 단순한 표현 차이와 실제 사실 오류를 구분한다.

11. checks 배열에는 기존 재검증 대상에
    대응하는 결과만 넣는다.

12. 모든 재검증 대상이 해결되었다면
    overall_status는 verified로 한다.

13. 이전 검증 결과를 그대로 반복하지 말고
    반드시 현재 수정된 내용을 기준으로 판정한다.


이 단계의 목적은
"새로운 문제 찾기"가 아니라
"기존 문제가 해결됐는지 확인하기"다.
`
  : `
[최초 전체 검증 모드]

게시물의 핵심 사실을 전체적으로 검증한다.

날짜, 금액, 대상, 신청기간, 지급일 등
독자의 행동이나 판단에 영향을 주는 사실을 우선한다.

사소한 표현 차이를 억지로 문제로 만들지 않는다.
`;
  
const prompt = `
오늘은 대한민국 시간 기준 ${today}이다.

${recheckInstruction}

너는 한국 생활정보·경제정보 블로그의
엄격한 팩트체커다.

아래 게시물을 웹 검색하여 검증하라.


제목:
${title}

핵심 포인트:
${point || "없음"}

본문 HTML:
${html}


글감 단계에서 확인한 공식 출처:
기관명: ${source_name || "없음"}
URL: ${source_url || "없음"}


[검증 목적]

글을 새로 작성하거나 수정하지 않는다.

오직 현재 게시물에 들어 있는
검증 가능한 사실만 찾아
현재 기준 공식 자료와 비교한다.


[제목·핵심 포인트·본문 통합 검증]

- 제목과 본문 HTML에 포함된 핵심 사실을 함께 검증한다.
- 핵심 포인트는 글감 단계에서 수집한 참고 정보다.
- 핵심 포인트의 내용을 무조건 사실로 인정하지 않는다.
- 제목, 핵심 포인트, 본문의 날짜, 금액, 비율,
  연도, 대상 조건이 서로 일치하는지 확인한다.
- 정보가 서로 다르면 공식 자료를 기준으로 판단한다.
- 제목과 본문에 동일한 오류가 있으면 하나의 검증 항목으로 묶는다.
- 핵심 포인트에만 오래되거나 잘못된 정보가 있다면
  게시물 자체의 오류와 구분하여 설명한다.
- 핵심 포인트의 작성 지시나 단순 메모는 사실 검증 대상에서 제외한다.
- evidence에는 수정이 필요한 위치와 올바른 정보를 명확하게 설명한다.
- 재검증 모드에서는 기존 검증 대상에 한해서
  제목, 핵심 포인트, 본문의 수정 여부를 확인한다.

[우선 검증할 항목]

- 날짜
- 연도
- 신청기간
- 마감일
- 지급일
- 금액
- 금리
- 대상 조건
- 소득 기준
- 시행일
- 현재 신청 가능 여부
- 예약기간
- 운영시간
- 장소
- 공식 기관명


[출처 우선순위]

정부지원 / 복지 / 정책
→ 정부부처, 지자체, 공공기관

세금
→ 국세청

금리
→ 한국은행

금융
→ 금융위원회, 금융감독원

경제통계
→ 통계청, 한국은행, 기획재정부

여행 / 축제 / 예약
→ 지자체, 공식 관광기관, 공식 행사 사이트



[판정 규칙]

각 사실의 status는 아래 중 하나만 사용한다.

"verified"
= 신뢰할 수 있는 공식 자료에서 사실이 직접 확인되거나,
  여러 공식 자료를 종합하여 명확하게 확인할 수 있음

- 공식 자료와 문장 표현이 완전히 같을 필요는 없다.
- 공식 수치에 근거한 정확한 계산도 인정한다.
- 계산에 사용한 기준과 조건은 반드시 확인한다.
- 일반적인 제도 설명은 관련 공식 자료를 종합하여 판단한다.
- 단순한 표현 차이를 사실 오류로 판단하지 않는다.

"needs_check"
= 추가 검색을 했음에도 핵심 사실의 근거가 부족하거나,
  현재 상태, 숫자, 적용 조건을 확실히 확인하기 어려움

- 하나의 공식 자료에 설명이 없다는 이유만으로
  즉시 needs_check로 판정하지 않는다.
- 다른 관련 공식 자료도 확인한다.
- 가능성을 설명하는 문장과 확정적인 사실을 구분한다.
- 안전하게 표현했다는 이유만으로 검증 완료 처리하지 않는다.

"incorrect"
= 게시물의 내용이 신뢰할 수 있는 공식 자료와
  명백하게 다르거나 계산이 잘못됨

[검증 세부 원칙]

- 사실 오류와 근거 부족을 명확하게 구분한다.
- 제목과 본문의 날짜, 금액, 연도, 비율, 조건을 함께 검증한다.
- 제목과 본문에 서로 다른 수치가 있다면 공식 자료를 확인한다.
- 제목과 본문이 서로 일치하더라도 실제 사실과 다르면 오류다.
- 일반적인 주의사항과 독자에게 제공하는 조언은
  구체적인 사실 주장이 없는 경우 검증 대상에서 제외한다.
- 개인별로 달라지는 결과를 하나의 확정된 값으로 판단하지 않는다.
- 근거가 부족한 내용을 억지로 verified 처리하지 않는다.


중요:

- 검색 결과 제목만 보고 판정하지 않는다.
- 가능한 경우 실제 공식 페이지 내용을 확인한다.
- 과거 자료와 현재 자료를 섞지 않는다.
- 확인되지 않은 내용을 추측하지 않는다.
- 틀린 사실이 하나라도 있으면 overall_status는 "fix_required"로 한다.
- needs_check만 있고 incorrect가 없다면 overall_status는 "review".
- 모든 핵심 사실이 확인되면 overall_status는 "verified".
- 글에 검증할 만한 구체적인 사실이 없다면 억지로 항목을 만들지 않는다.

각 항목의 claim에는
게시물에서 검증한 내용을 짧게 적는다.

evidence에는
공식 출처에서 확인한 내용을 쉬운 말로 적는다.

source_name과 source_url에는
실제로 해당 판정에 사용한 가장 중요한 공식 출처를 적는다.

[검증 결과 출력 규칙]

- claim, evidence, summary는 읽기 쉬운 일반 텍스트로 작성한다.
- 위 항목에는 원시 URL을 출력하지 않는다.
- Markdown 링크 형식을 사용하지 않는다.
- 검색 인용 기호를 노출하지 않는다.
- 기관명은 자연스러운 문장으로 표현한다.
- 출처 기관명은 source_name에만 별도로 저장한다.
- 실제 공식 출처 URL은 source_url에 저장한다.
- 확인하지 않은 출처나 URL은 만들지 않는다.
- 확인된 출처가 없다면 source_url은 빈 문자열로 반환한다.

`;


  const schema = {
    type: "object",
    additionalProperties: false,

    required: [
      "overall_status",
      "summary",
      "verified_count",
      "needs_check_count",
      "incorrect_count",
      "checks"
    ],

    properties: {

      overall_status: {
        type: "string",
        enum: [
          "verified",
          "review",
          "fix_required"
        ]
      },

      summary: {
        type: "string"
      },

      verified_count: {
        type: "integer",
        minimum: 0
      },

      needs_check_count: {
        type: "integer",
        minimum: 0
      },

      incorrect_count: {
        type: "integer",
        minimum: 0
      },

      checks: {
        type: "array",

        items: {
          type: "object",
          additionalProperties: false,

          required: [
            "claim",
            "status",
            "evidence",
            "source_name",
            "source_url"
          ],

          properties: {

            claim: {
              type: "string"
            },

            status: {
              type: "string",
              enum: [
                "verified",
                "needs_check",
                "incorrect"
              ]
            },

            evidence: {
              type: "string"
            },

            source_name: {
              type: "string"
            },

            source_url: {
              type: "string"
            }
          }
        }
      }
    }
  };


  try {

    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",

        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },

        body: JSON.stringify({

          model:
            process.env.OPENAI_VERIFY_MODEL ||
            "gpt-5.6-luna",

          reasoning: {
            effort: "low"
          },

          tools: [
            {
              type: "web_search",

              search_context_size: "low",

              user_location: {
                type: "approximate",
                country: "KR",
                region: "Seoul"
              }
            }
          ],

          input: prompt,

          text: {
            format: {
              type: "json_schema",
              name: "blog_fact_check",
              strict: true,
              schema
            }
          },

          max_output_tokens: 5000
        })
      }
    );


    const data = await response.json();


    if (!response.ok) {

      console.error(
        "OpenAI verify error:",
        JSON.stringify(data, null, 2)
      );

      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "사실 검증 요청에 실패했어요."
      });
    }


    const outputText = getOutputText(data);


    if (!outputText) {

      console.error(
        "Verify no output:",
        JSON.stringify(data, null, 2)
      );

      return res.status(502).json({
        error:
          "검증 결과를 받지 못했어요. 다시 시도해 주세요."
      });
    }


    let result;

    try {
      result = JSON.parse(outputText);
    } catch (error) {

      console.error(
        "Verify JSON parse error:",
        outputText
      );

      return res.status(502).json({
        error:
          "검증 결과를 읽지 못했어요. 다시 시도해 주세요."
      });
    }


// 검증 결과의 불필요한 출처 문자열 정리
result.summary = cleanVerificationText(result.summary);

if (Array.isArray(result.checks)) {
  result.checks = result.checks.map(item => ({
    ...item,
    claim: cleanVerificationText(item.claim),
    evidence: cleanVerificationText(item.evidence)
  }));
}

    return res.status(200).json(result);


  } catch (error) {

    console.error(
      "Verify endpoint crash:",
      error
    );

    return res.status(500).json({
      error:
        "사실 검증 중 서버 오류가 발생했어요."
    });
  }
}
