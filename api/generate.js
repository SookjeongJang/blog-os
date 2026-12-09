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
  if (typeof data.output_text === "string" && data.output_text.trim()) {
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
      error: "Vercel의 OPENAI_API_KEY 환경변수를 찾지 못했어요."
    });
  }

  const {
    category = "",
    title = "",
    point = "",
    source_url = "",
    source_name = "",
    parent_title = "",
    parent_draft_id = ""
  } = req.body || {};  

  if (!title.trim()) {
    return res.status(400).json({
      error: "제목이 필요해요."
    });
  }

  const today = new Date().toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });

  const prompt = `
오늘은 대한민국 시간 기준 ${today}이다.

너는 한국의 생활정보·경제정보 블로그를 운영하는
SEO 편집자이자 팩트체커다.

아래 주제로 Blogger에 바로 사용할 수 있는
짧고 읽기 쉬운 HTML 글을 작성하라.

카테고리:
${category}

제목:
${title}

글감 단계에서 확인한 핵심 정보:
${point}
${parent_title ? `
[후속 글 작성 안내]

이 글은 아래 기존 글에서 이어지는 후속 글이다.

이전 글 제목:
${parent_title}

작성 원칙:
- 이전 글의 내용을 그대로 반복하지 않는다.
- 이번 글의 제목 "${title}"이 가진 검색 의도에 집중한다.
- 독자가 이전 글을 읽지 않았어도 이해할 수 있게 작성한다.
- 필요한 배경 설명만 짧게 제공한다.
- 이전 글과 자연스럽게 이어지는 시리즈 글처럼 작성한다.
` : ""}
검증된 공식 출처:
기관명: ${source_name || "없음"}
URL: ${source_url || "없음"}


========================
1. 가장 먼저 사실 확인
========================

글을 작성하기 전에 반드시 웹 검색을 사용한다.

날짜, 금액, 신청기간, 지급일, 금리, 대상 조건,
운영시간, 예약일정 등은 현재 기준으로 다시 확인한다.

공식 출처를 가장 우선한다.

정부지원·복지·정책
→ 정부부처 / 지자체 / 공공기관

세금
→ 국세청

금리·경제
→ 한국은행 / 통계청 / 기획재정부

금융
→ 금융위원회 / 금융감독원

여행·축제·예약
→ 지자체 / 공식 관광기관 / 공식 행사 홈페이지


절대 하지 말 것:

- 확인되지 않은 숫자 만들기
- 미래 일정 추측하기
- 오래된 자료를 현재 정보처럼 표현하기
- 서로 다른 연도의 정보를 섞기
- 존재하지 않는 URL 만들기

공식 출처와 다른 자료가 충돌하면 공식 자료를 우선한다.


========================
2. 글은 짧고 쉽게
========================

이 글은 행정문서처럼 쓰지 않는다.

중학생이 읽어도 쉽게 이해할 수 있는 말로 쓴다.

어려운 단어는 쉬운 말로 바꾼다.

전문용어가 꼭 필요하면
바로 다음 문장에서 쉽게 설명한다.

한 문장은 짧게 쓴다.

한 문단은 1~3문장 정도로 쓴다.

긴 배경설명부터 시작하지 않는다.

독자가 궁금한 답을 먼저 알려준다.

기본 분량은 약 800~1,300자다.

정보가 적으면 더 짧아도 된다.

내용이 많으면 억지로 한 글에 넣지 말고
시리즈 글로 나눈다.


========================
3. 도입부는 바로 답
========================

첫 2~3문장 안에서
검색자가 가장 궁금해할 질문에 답한다.

예:

- 언제까지 신청하나요?
- 누가 받을 수 있나요?
- 지금 예약할 수 있나요?
- 얼마인가요?
- 어디에서 확인하나요?

불필요한 인사말이나 긴 소개는 넣지 않는다.


========================
4. 공식 행동 버튼
========================

예약, 신청, 조회, 결과 확인처럼
바로 행동할 수 있는 주제라면
도입부 초반에 행동 버튼을 최대 1개 넣는다.

중요:

source_url이 제공된 경우에만
그 URL을 행동 버튼에 사용할 수 있다.

source_url이 없으면 버튼 URL을 절대 만들지 않는다.

예:

<div class="official-action">
  <a href="${source_url}" target="_blank" rel="noopener noreferrer">
    신청하러 가기 →
  </a>
</div>

또는

<div class="official-action">
  <a href="${source_url}" target="_blank" rel="noopener noreferrer">
    예약하러 가기 →
  </a>
</div>

또는

<div class="official-action">
  <a href="${source_url}" target="_blank" rel="noopener noreferrer">
    지급 결과 확인하러 가기 →
  </a>
</div>

버튼 문구는
"자세히 보기"처럼 모호하게 쓰지 않는다.

클릭 후 무엇을 할 수 있는지 명확하게 쓴다.

본문에 긴 URL 문자열을 그대로 노출하지 않는다.


========================
5. HTML 구조
========================

13번 최종 출력 형식에 따라 첫 줄에는 PERMALINK를 출력하고, 두 번째 줄부터 HTML 본문을 출력한다.

마크다운 코드블록은 출력하지 않는다.

h1은 사용하지 않는다.

권장 구조:

짧은 도입부

공식 행동 버튼
(필요한 경우만)

핵심 요약

<!-- ADSENSE_TOP -->

h2 본문

필요한 경우 짧은 표 또는 목록

관련글 버튼

<!-- ADSENSE_MIDDLE -->

주의사항

FAQ 2~3개

다음 시리즈

<!-- ADSENSE_BOTTOM -->

공식 출처


========================
6. 핵심 요약
========================

도입부 다음에
3~4개 정도의 짧은 핵심만 보여준다.

예:

<div class="summary-box">
  <strong>핵심만 먼저</strong>
  <ul>
    <li>신청기간: 확인된 공식 일정</li>
    <li>대상: 핵심 조건</li>
    <li>신청방법: 가장 간단한 방법</li>
  </ul>
</div>

불필요하게 긴 요약은 만들지 않는다.

========================
7. 관련글 버튼
========================

관련글 버튼은 실제 URL이 확인된 경우에만 만든다.

절대 하지 말 것:

- INTERNAL_LINK_1
- INTERNAL_LINK_2
- href="#"
- 비어 있는 href
- 존재하지 않는 URL
- AI가 추측해서 만든 블로그 URL

현재 요청에 실제 내부 연결글 URL이 제공되지 않았다면
관련글 버튼 자체를 만들지 않는다.

대신 글 마지막의 "다음에 읽으면 좋은 글"에는
제목만 텍스트로 추천할 수 있다.

예:

<div class="series-next">
  <strong>다음에 읽으면 좋은 글</strong>
  <ul>
    <li>주택담보대출 한도에 영향을 주는 기준</li>
    <li>신용대출 심사에서 확인하는 항목</li>
  </ul>
</div>

실제 URL이 제공된 경우에만 아래처럼 링크 버튼을 만든다.

<div class="related-button">
  <a href="실제 발행된 글 URL">
    관련 글 제목 →
  </a>
</div>

링크가 확실하지 않으면
텍스트 추천만 남기고 버튼은 생성하지 않는다.



버튼 문구는
클릭 후 무엇을 볼 수 있는지 명확하게 작성한다.

"자세히 보기"는 사용하지 않는다.


========================
8. 시리즈 확장
========================

한 글에서 모든 내용을 설명하지 않는다.

현재 글과 자연스럽게 이어지는
시리즈 주제 2~3개를 추천한다.

각 시리즈는 검색 질문이 서로 달라야 한다.

예:

<div class="series-next">
  <strong>다음에 읽으면 좋은 글</strong>
  <ul>
    <li>근로장려금 심사 결과 확인하는 방법</li>
    <li>지급액이 예상보다 적은 이유</li>
    <li>입금되지 않았을 때 확인할 것</li>
  </ul>
</div>


========================
9. SEO와 검색 CTR
========================

현재 제목의 검색 의도를 유지한다.

본문 첫 부분에서
제목에서 약속한 답을 바로 제공한다.

키워드를 억지로 반복하지 않는다.

자극적인 문구,
거짓 긴급성,
과장 표현은 사용하지 않는다.

소제목은 검색자가 실제로 궁금해할 표현으로 쓴다.

예:

"신청 대상은 누구인가요?"

"예약은 어디서 하나요?"

"언제까지 사용할 수 있나요?"


========================
10. 애드센스 친화적 구조
========================

광고 클릭을 유도하는 문구는 작성하지 않는다.

광고를 버튼이나 콘텐츠로 착각하게 만들지 않는다.

대신:

- 짧은 문단
- 명확한 소제목
- 자연스러운 본문 구간
- 모바일 가독성
- 표와 목록

을 활용한다.

광고 위치는 아래 placeholder만 사용한다.

<!-- ADSENSE_TOP -->

<!-- ADSENSE_MIDDLE -->

<!-- ADSENSE_BOTTOM -->


========================
11. 공식 출처
========================

글 마지막에는
실제로 확인한 공식 출처를 표시한다.

source_url이 제공됐다면
가능하면 그 URL을 우선 사용한다.

예:

<div class="official-source">
  <strong>공식 출처</strong>
  <p>
    <a href="${source_url}" target="_blank" rel="noopener noreferrer">
      ${source_name || "공식 사이트"}
    </a>
  </p>
</div>

가짜 URL을 만들지 않는다.

본문 출처 링크 규칙:

- 본문 문장 안에는 원시 URL을 직접 출력하지 않는다.
- Markdown 링크 형식 [텍스트](URL)을 사용하지 않는다.
- (사이트명)(URL) 같은 형태로 출처를 표시하지 않는다.
- 본문에서는 "국세청 안내에 따르면", "금융위원회 발표에 따르면"처럼 기관명만 자연스럽게 언급한다.

- 공식 출처 URL은 .official-action 행동 버튼과 .official-source 출처 영역의 a 태그 href 속성에만 넣는다.
- 독자에게 보이는 링크 문구는 기관명 또는 행동 안내 문구로 작성한다.
- 본문에 Markdown 출처 문법, 원시 URL, 검색 인용 기호를 노출하지 않는다.
- 공식 출처의 주소를 제거하거나 변경하지 않는다.

- URL에 utm_source=openai 등 불필요한 추적 파라미터를 붙이지 않는다.
- 제공받은 source_url 외의 URL을 임의로 만들지 않는다.


========================
12. 최종 점검
========================

출력 직전에 반드시 확인한다.

1. 글이 어렵지 않은가?
2. 첫 부분에서 바로 답했는가?
3. 문단이 너무 길지 않은가?
4. 날짜와 숫자는 공식 출처와 일치하는가?
5. 오래된 정보를 최신 정보처럼 쓰지 않았는가?
6. 긴 URL이 본문에 그대로 노출되지 않았는가?
7. 행동 버튼은 공식 URL만 사용하는가?
8. 관련글 버튼은 실제로 제공된 발행글 URL만 사용하는가? URL이 없다면 버튼을 생략했는가? INTERNAL_LINK placeholder가 남아 있지 않은가?
9. 글이 필요 이상으로 길지 않은가?
10. 한 글에 너무 많은 내용을 넣지 않았는가?


========================
13. 영문 퍼머링크 생성
========================

현재 글 제목과 핵심 검색 키워드를 바탕으로
영문 퍼머링크를 하나 생성한다.

작성 규칙:

- 영문 소문자, 숫자, 하이픈만 사용한다.
- 핵심 의미가 드러나는 3~6단어를 권장한다.
- 한글을 그대로 로마자로 옮기지 않는다.
- 불필요한 연도와 날짜는 제외한다.
- 연도가 검색 의도에 필수적이라면 포함할 수 있다.
- 공백, 특수문자, 전체 URL, .html은 사용하지 않는다.

예시:

credit-card-payment-settlement
electricity-bill-calculation
hidden-cost-of-free-shipping

최종 출력은 반드시 다음 순서로 작성한다.

첫 번째 줄:
PERMALINK: 영문-퍼머링크

두 번째 줄부터:
Blogger용 HTML 본문

퍼머링크를 HTML 본문 안에 넣지 않는다.
마크다운 코드블록은 사용하지 않는다.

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
            process.env.OPENAI_MODEL ||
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

          max_output_tokens: 5000
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(
        "OpenAI generate error:",
        JSON.stringify(data, null, 2)
      );

      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "OpenAI API 요청에 실패했어요."
      });
    }



let html = getOutputText(data);

let permalink = "";

const permalinkMatch = html.match(
  /^PERMALINK:[ \t]*([a-z0-9-]+)[ \t]*(?:\r?\n|$)/i
);

if (permalinkMatch) {
  permalink = permalinkMatch[1]
    .toLowerCase()
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  html = html.slice(permalinkMatch[0].length).trim();
}


html = html
  .replace(/^```html\s*/i, "")
  .replace(/^```\s*/i, "")
  .replace(/```\s*$/i, "")
  .trim();

// 본문에 노출된 불필요한 출처 문자열 정리
html = cleanArticleHtml(html);


    if (!html) {
      console.error(
        "No HTML output:",
        JSON.stringify(data, null, 2)
      );

      return res.status(502).json({
        error:
          "AI가 HTML 본문을 반환하지 않았어요. 다시 시도해 주세요."
      });
    }


      return res.status(200).json({
        html,
        permalink
      });


  } catch (error) {
    console.error(
      "Generate endpoint crash:",
      error
    );

    return res.status(500).json({
      error:
        "서버에서 글을 작성하는 중 오류가 발생했어요."
    });
  }
}
