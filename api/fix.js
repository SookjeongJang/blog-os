function cleanArticleHtml(html) {
  return String(html || "")
    .replace(/<!--[\s\S]*?-->|<[^>]*>|[^<]+/g, part => {
      // HTML 태그와 광고 주석은 그대로 유지
      if (part.startsWith("<")) return part;

      // 본문에 노출된 마크다운 출처 제거
      return part
        .replace(/\(\s*\[[^\]]+\]\s*\(https?:\/\/[^\s)]+\)\s*\)/gi, "")
        .replace(/\[[^\]]+\]\s*\(https?:\/\/[^\s)]+\)/gi, "")
        .replace(/\([^()\s]+\.[a-z]{2,}\)\s*\(https?:\/\/[^\s)]+\)/gi, "")
        .replace(/\(\s*https?:\/\/[^\s)]+\s*\)/gi, "")
        .replace(/https?:\/\/[^\s<>"')]+/gi, "")
        .replace(/\(\s*\)/g, "")
        .replace(/[ \t]{2,}/g, " ");
    })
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
  verification = null,
  source_url = "",
  source_name = ""
} = req.body || {};


  if (!title.trim()) {
    return res.status(400).json({
      error: "제목이 필요해요."
    });
  }

  if (!html.trim()) {
    return res.status(400).json({
      error: "수정할 글이 없어요."
    });
  }

  if (
    !verification ||
    !Array.isArray(verification.checks)
  ) {
    return res.status(400).json({
      error: "사실 검증 결과가 없어요. 먼저 사실 검증을 해주세요."
    });
  }

  const problems = verification.checks.filter(
    item =>
      item.status === "incorrect" ||
      item.status === "needs_check"
  );

  if (!problems.length) {
    return res.status(400).json({
      error: "수정할 사실 오류가 없어요."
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

  const prompt = `
오늘은 대한민국 시간 기준 ${today}이다.

너는 한국 생활정보·경제정보 블로그의
팩트 수정 편집자다.

아래 글은 이미 작성된 Blogger용 HTML이다.

전체 글을 새로 쓰지 말고,
사실 검증에서 문제가 확인된 부분만
최소한으로 수정하라.



제목:
${title}

현재 핵심 포인트:
${point || "없음"}

현재 HTML:
${html}



글감 단계의 공식 출처:
기관명: ${source_name || "없음"}
URL: ${source_url || "없음"}


사실 검증에서 문제가 된 항목:
${JSON.stringify(problems, null, 2)}


[제목·핵심 포인트·본문 통합 수정 원칙]

- 사실 검증에서 발견된 문제만 수정한다.
- 제목에 사실 오류가 없다면 기존 제목을 그대로 유지한다.
- 제목에 잘못된 날짜, 금액, 수치, 조건이 있다면 바로잡는다.
- 핵심 포인트의 잘못된 사실도 함께 수정한다.
- 핵심 포인트의 작성 지시와 유효한 정보는 유지한다.
- 제목과 핵심 포인트, 본문의 핵심 사실을 일치시킨다.
- 근거가 부족한 사실을 추측해서 수정하지 않는다.
- 검색 의도와 기존 글의 주제를 변경하지 않는다.
- 기존 퍼머링크와 발행 주소는 변경하지 않는다.
- 수정할 필요가 없는 내용은 원문 그대로 유지한다.

[수정 원칙]

1. incorrect 항목은 반드시 공식 출처 기준으로 바로잡는다.

2. needs_check 항목은
   현재 공식 자료에서 확실히 확인할 수 있으면 수정한다.

3. 끝까지 확실히 확인되지 않는 내용은
   추측해서 새 사실을 만들지 않는다.

4. 확인할 수 없는 문장이 독자를 오해하게 만들 수 있다면
   단정 표현을 제거하거나
   "공식 안내에서 별도 확인이 필요합니다"처럼 안전하게 수정한다.

5. 날짜, 금액, 지급일, 신청기간, 대상 조건 등
   숫자와 조건은 공식 자료와 일치해야 한다.

6. 기존 글의 말투와 쉬운 문장 스타일은 유지한다.

7. 이미 맞는 문장, 소제목, FAQ, 요약,
   광고 placeholder는 최대한 그대로 둔다.

8. official-action 버튼의 URL은
   검증된 공식 URL만 사용한다.

9. 실제 URL이 없는 내부 링크 버튼은 만들지 않는다.
기존 HTML에 INTERNAL_LINK, href="#" 등
placeholder 링크가 있다면 제거한다.

10. 아래 광고 placeholder도 그대로 유지한다.

<!-- ADSENSE_TOP -->
<!-- ADSENSE_MIDDLE -->
<!-- ADSENSE_BOTTOM -->

11. 글을 불필요하게 길게 만들지 않는다.

12. 새로운 관련 정보를 임의로 추가하지 않는다.

13. HTML 구조를 깨뜨리지 않는다.

14. h1은 추가하지 않는다.

15. 마크다운 코드블록은 출력하지 않는다.

16. 본문에 원시 URL을 직접 노출하지 않는다.

17. Markdown 출처 링크와 검색 인용 기호를
    본문에 출력하지 않는다.

18. 공식 출처 URL은 official-action 버튼과
    official-source 영역의 a 태그 href 속성에만 넣는다.

19. 기존의 정상적인 공식 출처 링크와
    실제 발행된 내부 연결글은 유지한다.
    단, 잘못된 출처는 검증된 공식 출처로 수정한다.

20. 본문에서는 기관명을 자연스럽게 언급하고,
    독자에게 보이는 링크 문구는 기관명 또는
    명확한 행동 안내 문구로 작성한다.

21. utm_source=openai 등 불필요한 추적 파라미터를
    새로 추가하지 않는다.

22. 최종 출력 전에 본문에 노출된 긴 URL과
    불필요한 출처 문자열이 없는지 확인한다.




[최종 출력 규칙]

수정 결과는 반드시 JSON 객체로 반환한다.

반환 항목:

- title: 수정된 제목
- point: 수정된 핵심 포인트
- html: 수정된 Blogger용 HTML 본문

수정할 필요가 없는 항목은 기존 내용을 그대로 반환한다.

기존 핵심 포인트가 비어 있다면 빈 문자열로 반환한다.

세 항목을 모두 반환하며 누락하지 않는다.

HTML 본문에는 제목이나 핵심 포인트를 중복 삽입하지 않는다.

JSON 외에 설명이나 마크다운 코드블록을 출력하지 않는다.

`;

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
            process.env.OPENAI_FIX_MODEL ||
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
    name: "blog_fact_fix",
    strict: true,
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["title", "point", "html"],
      properties: {
        title: {
          type: "string"
        },
        point: {
          type: "string"
        },
        html: {
          type: "string"
        }
      }
    }
  }
},

max_output_tokens: 6000

        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(
        "OpenAI fix error:",
        JSON.stringify(data, null, 2)
      );

      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "글 수정 요청에 실패했어요."
      });
    }

    

const outputText = getOutputText(data);

let result;

try {
  result = JSON.parse(outputText);
} catch (error) {
  console.error("Fix JSON parse error:", error);

  return res.status(502).json({
    error: "수정 결과를 읽지 못했어요. 다시 시도해 주세요."
  });
}

// 수정 결과 형식 확인
if (
  !result ||
  typeof result.title !== "string" ||
  typeof result.point !== "string" ||
  typeof result.html !== "string" ||
  !result.title.trim() ||
  !result.html.trim()
) {
  return res.status(502).json({
    error: "수정 결과가 올바르지 않아요."
  });
}

// 수정된 HTML 정리
let fixedHtml = result.html
  .replace(/^```html\s*/i, "")
  .replace(/^```\s*/i, "")
  .replace(/```\s*$/i, "")
  .trim();

// 본문에 노출된 불필요한 출처 문자열 정리
fixedHtml = cleanArticleHtml(fixedHtml);

if (!fixedHtml) {
  return res.status(502).json({
    error: "수정된 HTML을 받지 못했어요."
  });
}

// 통합 수정 결과 반환
return res.status(200).json({
  title: result.title.trim(),
  point: result.point.trim(),
  html: fixedHtml
});


  } catch (error) {
    console.error(
      "Fix endpoint crash:",
      error
    );

    return res.status(500).json({
      error:
        "검증 결과를 반영하는 중 서버 오류가 발생했어요."
    });
  }
}
