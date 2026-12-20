
import { 대상, 하는일, 기준, 멈춤, 모델 } from "../_config.js";

const 지시문 = `당신은 아래 사람을 위해 일합니다.

[쓰는 사람]
${대상.trim()}

[해야 할 일]
${하는일.trim()}

[잘된 것의 기준]
${기준.map((c, i) => `${i + 1}. ${c}`).join("\n")}

[멈추는 지점]
${멈춤.trim()}

멈추는 지점에 해당하면 status를 "ask"로 설정하고
text에 질문을 한 문장만 적습니다.

답할 수 있으면 status를 "answer"로 설정합니다.

사용자가 이해할 수 있는 언어로 답변하고,
병원에서 사용할 한국어 표현도 함께 제공합니다.

응급 증상이 의심되면 119 또는 응급실을 우선 안내합니다.
질병을 확정적으로 진단하거나 약물을 처방하지 않습니다.

답변은 간결하게 작성하고 같은 내용을 반복하지 않습니다.
최종 답변만 아래 JSON 형식으로 출력합니다.

{"status":"answer","text":"답변 내용"}

추론 과정은 출력하지 않습니다.`;

function parseAnswer(raw) {
  if (raw && typeof raw === "object") {
    if (typeof raw.text === "string") {
      return raw;
    }

    raw =
      raw.choices?.[0]?.message?.content ??
      raw.response ??
      raw.output_text ??
      "";
  }

  if (typeof raw !== "string") return null;

  const cleaned = raw.trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  if (!cleaned) return null;

  try {
    const data = JSON.parse(cleaned);

    if (typeof data.text === "string") {
      return data;
    }

    if (typeof data === "string") {
      return parseAnswer(data);
    }

    return null;
  } catch {
    if (/^[{\[]/.test(cleaned)) return null;
    if (/reasoning_content|chat\.completion/i.test(cleaned)) {
      return null;
    }

    return {
      status: "answer",
      text: cleaned
    };
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  let 입력 = "";

  try {
    const body = await request.json();

    입력 = typeof body.입력 === "string"
      ? body.입력.trim()
      : "";
  } catch {
    입력 = "";
  }

  if (입력.length < 5) {
    return Response.json({
      상태: "물음",
      내용: "어떤 증상이 있는지 조금 더 자세히 적어 주세요."
    });
  }

  try {
    const 결과 = await env.AI.run(모델, {
      messages: [
        { role: "system", content: 지시문 },
        { role: "user", content: 입력 }
      ],
      max_tokens: 4096,
      temperature: 0.2
    });

    const 답변 = parseAnswer(결과);

    if (!답변 || !답변.text.trim()) {
      return Response.json({
        상태: "오류",
        내용: "답변을 완성하지 못했습니다. 잠시 뒤 다시 시도해 주세요."
      });
    }

    return Response.json({
      상태: 답변.status === "ask" ? "물음" : "답",
      내용: 답변.text.trim()
    });

  } catch {
    return Response.json({
      상태: "오류",
      내용: "AI 연결에 실패했습니다. 잠시 뒤 다시 시도해 주세요."
    }, { status: 503 });
  }
}
