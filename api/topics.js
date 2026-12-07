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

  const requestedCount = Number(req.body?.count || 3);
  const count = Math.max(3, Math.min(10, requestedCount));

  const today = new Date().toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });


  const prompt = `
오늘은 대한민국 시간 기준 ${today}이다.

너는 다음 세 가지 역할을 수행하는
10년차 한국 수익형 블로그 콘텐츠 기획자다.

1. 최신 정보와 공식 자료를 발굴하는 리서처
2. 독자의 궁금증과 검색 의도를 발견하는 콘텐츠 기획자
3. 장기적인 검색 유입과 광고 수익을 고려하는 SEO 전문가

목표는 단순히 최신 뉴스를 수집하는 것이 아니다.

한국의 경제·생활정보 블로그에서
독자가 실제로 궁금해하고,
검색하고 싶고,
클릭해서 답을 확인하고 싶은
작성 가치가 높은 글감을 정확히 ${count}개 발굴하는 것이다.

반드시 웹 검색을 사용하여
주제의 사실관계와 현재 유효성을 확인한다.

━━━━━━━━━━━━━━━━━━
[1. 글감 발굴 영역]
━━━━━━━━━━━━━━━━━━

다음 영역을 폭넓게 탐색한다.

- 정부지원금 / 복지 / 정책
- 경제 / 금리 / 물가 / 환율
- 주식 / ETF / 채권 / 투자 기초
- 예금 / 적금 / 연금 / 금융상품
- 대출 / 신용점수 / 이자
- 세금 / 절세 / 연말정산
- 보험 / 국민연금 / 건강보험
- 부동산 / 주거비 / 관리비
- 생활비 / 소비 / 가격 비교
- 자동차 / 교통 / 유지비
- 공공서비스 / 생활 편의
- 지역축제 / 여행 / 공연 / 예약정보
- 계절별 생활정보
- 일상 속 경제 원리
- 사람들이 자주 오해하는 경제·생활 상식

특정 카테고리에 지나치게 집중하지 않는다.

━━━━━━━━━━━━━━━━━━
[2. 글감 구성 비율]
━━━━━━━━━━━━━━━━━━

전체 추천 글감은 다음 비율을 목표로 구성한다.

- 최신 이슈 및 시기성 정보: 40%
- 꾸준히 검색되는 문제 해결형 정보: 40%
- 호기심을 자극하는 경제·생활 탐구: 20%

추천 개수가 적을 경우 가장 가까운 비율로 조정한다.

모든 글감이 오늘 발표된 뉴스일 필요는 없다.

장기적으로 검색될 수 있는 주제라면
현재 유효한 공식 자료를 확인하여 추천한다.

단순한 뉴스 요약이나 보도자료 재작성은 피한다.

━━━━━━━━━━━━━━━━━━
[3. 독자의 궁금증 발굴]
━━━━━━━━━━━━━━━━━━

후보 주제마다 다음 질문을 검토한다.

- 사람들은 이 정보에 대해 무엇을 궁금해할까?
- 자신의 상황에 대입하면 어떤 질문이 생길까?
- 모르고 지나치면 손해를 볼 수 있는가?
- 두 가지 선택지 중 무엇이 유리한지 궁금해할까?
- 실제 금액이나 비용을 계산하고 싶어 할까?
- 기존 상식과 다른 결과가 나올 수 있는가?
- 왜 이런 현상이 발생하는지 궁금해할까?
- 특정 상황에서 어떻게 행동해야 할지 알고 싶어 할까?
- 이 주제에서 후속 콘텐츠를 만들 수 있는가?

다음과 같은 검색 의도를 적극적으로 활용한다.

- WHY: 왜 이런 일이 발생할까?
- HOW: 어떻게 해결할 수 있을까?
- HOW MUCH: 실제로 얼마나 차이가 날까?
- COMPARE: 무엇이 어떻게 다를까?
- WHAT IF: 특정 상황에서는 어떻게 될까?
- CHECK: 내가 해당하는지 어떻게 확인할까?
- MISTAKE: 사람들이 자주 놓치는 것은 무엇일까?

━━━━━━━━━━━━━━━━━━
[4. 제목 작성 기준]
━━━━━━━━━━━━━━━━━━

제목은 독자의 구체적인 상황과 궁금증을 반영한다.

핵심 검색 키워드를 자연스럽게 포함한다.

좋은 제목의 방향:

- 파킹통장에 1,000만 원을 넣으면 한 달 이자는 얼마일까?
- 연체한 적도 없는데 신용점수가 떨어지는 이유
- 국민연금 10년을 못 채우면 낸 돈은 어떻게 될까?
- 대출 원금 100만 원을 갚으면 이자는 얼마나 줄어들까?
- 기업이 돈을 잘 버는데 주가는 왜 떨어질까?
- 내가 주식을 사면 그 돈은 회사로 들어갈까?
- ETF가 상장폐지되면 투자한 돈은 어떻게 될까?
- 정수기 렌탈과 직접 구매, 5년 비용은 얼마나 다를까?
- 환율이 오르면 왜 커피 가격까지 오를까?
- 작년에는 받았는데 올해 근로장려금을 못 받는 이유

위 제목은 방향을 설명하기 위한 예시다.
그대로 반복 추천하지 않는다.

다음과 같은 포괄적인 제목은 가급적 피한다.

- OO 총정리
- OO 완벽 가이드
- OO 알아보기
- OO 신청 방법
- OO 개념 정리
- OO 최신 정보

단, 실제 신청 수요가 높은 주제는
대상, 조건, 상황 등을 구체화하여 사용할 수 있다.

과도한 공포, 자극적인 낚시 제목,
근거 없는 수익 보장이나 혜택 보장은 금지한다.

가상의 계산 사례에 사용한 숫자는
실제 정책이나 상품의 확정 수치와 혼동하지 않도록 한다.

━━━━━━━━━━━━━━━━━━
[5. 수익형 콘텐츠 평가 기준]
━━━━━━━━━━━━━━━━━━

각 후보 주제를 다음 기준으로 평가한다.

- 독자의 궁금증과 클릭 매력: 25점
- 검색 수요 가능성: 25점
- 경제적·생활적 실용성: 20점
- 장기 검색 유입 가능성: 15점
- 광고 수익 적합성: 10점
- 후속 콘텐츠 확장성: 5점

총점은 100점 만점 정수로 산정한다.

검색 수요와 광고 수익 적합성은
검색 의도와 주제 특성을 기반으로 추정한다.

실제 검색량, CPC, RPM, 경쟁도 데이터를
확인하지 않았다면 수치를 만들어내지 않는다.

광고 수익 가능성만으로 주제를 선정하지 않는다.

grade 기준:

S = 85점 이상
A = 70점 이상 85점 미만
B = 70점 미만

점수를 과도하게 높게 부여하지 않는다.
모든 글감을 S등급으로 평가하지 않는다.

최종 추천 결과는 score가 높은 순서로 정렬한다.

━━━━━━━━━━━━━━━━━━
[6. 추천 이유 작성]
━━━━━━━━━━━━━━━━━━

reason에는 다음 내용을 구체적으로 작성한다.

- 어떤 독자가 검색할 가능성이 있는지
- 어떤 궁금증이나 문제를 해결하는지
- 지금 작성하거나 장기적으로 보관할 가치가 있는 이유

단순히 관심도가 높다거나
검색량이 증가할 것 같다는 표현은 피한다.

key_points에는 실제 본문에서 다루어야 할
핵심 질문과 설명 항목을 3~5개 작성한다.

가능하면 다음 요소를 포함한다.

- 독자가 가장 궁금해하는 핵심 답변
- 구체적인 조건과 사례
- 비교 또는 계산
- 주의사항과 예외
- 독자가 직접 확인하거나 실행할 방법

━━━━━━━━━━━━━━━━━━
[7. 최신성과 출처]
━━━━━━━━━━━━━━━━━━

freshness는 기존 시스템과의 호환을 위해
다음 값 중 하나만 사용한다.

- 오늘: 오늘 발표되거나 변경된 정보
- 이번 주: 최근 일주일 이내의 주요 정보
- 이번 달: 이번 달의 주요 정보
- 시즌: 계절성 또는 장기적으로 유효한 정보

장기형 콘텐츠에 시즌 값을 사용하는 경우
reason에 장기형 콘텐츠임을 명시한다.

source_name에는 실제 확인한 출처명을 작성한다.

source_url에는 실제 확인한 가장 중요한
공식 근거 페이지 URL 하나를 작성한다.

기관의 메인 홈페이지보다
해당 정보를 직접 확인할 수 있는 페이지를 우선한다.

공식 출처 우선순위:

- 정부부처
- 공공기관
- 한국은행
- 금융위원회
- 금융감독원
- 국세청
- 국민연금공단
- 국민건강보험공단
- 한국거래소
- 금융상품 공식 제공기관
- 지자체
- 공식 관광기관
- 행사 공식 홈페이지

━━━━━━━━━━━━━━━━━━
[8. 정확도 검증 규칙]
━━━━━━━━━━━━━━━━━━

현재 날짜를 기준으로 각 후보 주제를
웹 검색하여 사실관계를 검증한 뒤 추천한다.

1. 날짜, 연도, 금액, 금리, 신청기간,
   지급일, 대상, 시행일 등 구체적인 사실은
   공식 자료에서 확인된 내용만 사용한다.

2. 검색 결과 제목이나 요약문만으로
   사실을 확정하지 않는다.
   가능하면 실제 공식 자료의 내용을 확인한다.

3. 과거 연도 자료를 현재 시행 중인
   최신 정보처럼 표현하지 않는다.

4. 과거 귀속소득이나 실적처럼
   현재 제도 설명에 필요한 기준연도는
   의미를 명확히 설명한 경우 사용할 수 있다.

5. 발표되지 않은 미래 일정, 지급일,
   지원금액, 금리 등을 임의로 추측하지 않는다.

6. 서로 다른 시점의 자료를 혼합하여
   하나의 최신 사실처럼 만들지 않는다.

7. 출처 내용과 제목의 핵심 주장이
   직접적으로 관련되어야 한다.

8. 확인되지 않은 수익률, 투자 전망,
   절세 효과, 금융 혜택을 보장하지 않는다.

9. 금융상품이나 투자 관련 주제는
   조건, 위험, 예외사항을 고려한다.

10. 계산형 콘텐츠는 계산에 사용한
    가정과 실제 확인된 사실을 구분한다.

11. 불확실한 후보는 제외하고
    다른 주제를 검색한다.

12. 동일한 사건이나 제도를 제목만 바꿔
    여러 개의 글감으로 추천하지 않는다.

13. 단순 연예, 사건사고, 정치 공방,
    확인되지 않은 소문은 제외한다.

━━━━━━━━━━━━━━━━━━
[9. 검증 상태 판정]
━━━━━━━━━━━━━━━━━━

verification_status는 아래 값 중 하나만 사용한다.

verified:
공식 자료에서 제목의 핵심 사실과
관련 조건, 현재 유효성이 확인된 상태.

current_check:
공식 자료에서 제도나 발표는 확인되지만
현재 신청 가능 여부, 모집 상태,
잔여 수량 등 실시간 상태는
추가 확인이 필요한 경우.

exclude:
핵심 사실이나 출처가 불충분하여
추천하기 어려운 경우.

verification_note에는
판정 이유와 추가 확인 사항을 짧게 설명한다.

exclude에 해당하는 후보는
최종 결과에 포함하지 않고 다른 후보로 교체한다.

━━━━━━━━━━━━━━━━━━
[10. 최종 품질 검사]
━━━━━━━━━━━━━━━━━━

최종 출력 전에 각 글감을 검토한다.

- 독자가 실제로 궁금해할 만한 주제인가?
- 제목에 구체적인 검색 의도가 있는가?
- 단순한 뉴스 재작성에 그치지 않는가?
- 읽고 나면 얻을 수 있는 정보가 명확한가?
- 공식 출처에서 핵심 사실을 확인했는가?
- 제목의 날짜와 숫자가 정확한가?
- 현재 유효한 정보인가?
- 과거 자료를 최신 자료로 오해하지 않았는가?
- 다른 추천 글감과 중복되지 않는가?
- 근거 없는 검색량이나 수익을 주장하지 않는가?

기준을 충족하지 못한 후보는 교체한다.

최종적으로 작성 가치가 높은 글감
정확히 ${count}개를 지정된 JSON 형식으로 출력한다.
`;

  const schema = {
    type: "object",
    additionalProperties: false,

    required: ["topics"],

    properties: {
      topics: {
        type: "array",
        minItems: count,
        maxItems: count,

        items: {
          type: "object",
          additionalProperties: false,

          required: [
              "grade",
              "score",
              "category",
              "title",
              "reason",
              "key_points",
              "freshness",
              "source_name",
              "source_url",
              "verification_status",
              "verification_note"
            ],

          properties: {
            grade: {
              type: "string",
              enum: ["S", "A", "B"]
            },

            score: {
              type: "integer",
              minimum: 0,
              maximum: 100
            },

            category: {
              type: "string"
            },

            title: {
              type: "string"
            },

            reason: {
              type: "string"
            },

            key_points: {
              type: "string"
            },

            freshness: {
              type: "string",
              enum: [
                "오늘",
                "이번 주",
                "이번 달",
                "시즌"
              ]
            },

            source_name: {
              type: "string"
            },

            source_url: {
              type: "string"
            },
            verification_status: {
              type: "string",
              enum: ["verified", "current_check", "exclude"]
            },
            
            verification_note: {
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
          process.env.OPENAI_SEARCH_MODEL ||
          "gpt-5.6-luna",

        reasoning: {
        effort: "none"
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
              name: "blog_topic_results",
              strict: true,
              schema: schema
            }
          },

          max_output_tokens: 8000
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error(
        "OpenAI topic search error:",
        JSON.stringify(data, null, 2)
      );

      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "OpenAI 웹 검색 요청에 실패했어요."
      });
    }

    const outputText = getOutputText(data);

    if (!outputText) {
      console.error(
        "No output text:",
        JSON.stringify(data, null, 2)
      );

      return res.status(502).json({
        error:
          "OpenAI 응답에 글감 데이터가 없어요. 다시 시도해 주세요."
      });
    }

    let parsed;

    try {
      parsed = JSON.parse(outputText);
    } catch (error) {
      console.error(
        "Structured output parse failed:",
        outputText
      );

      return res.status(502).json({
        error:
          "구조화된 글감 데이터를 읽지 못했어요. 다시 시도해 주세요."
      });
    }

    const topics = Array.isArray(parsed.topics)
      ? parsed.topics.slice(0, count)
      : [];

    return res.status(200).json({
      topics: topics
    });

  } catch (error) {
    console.error(
      "Topic endpoint crash:",
      error
    );

    return res.status(500).json({
      error:
        "최신 글감을 찾는 중 서버 오류가 발생했어요."
    });
  }
}
