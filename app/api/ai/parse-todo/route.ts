import { google } from "@ai-sdk/google";
import { generateObject } from "ai";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";

/**
 * AI가 파싱한 할 일 데이터 스키마
 */
const ParsedTodoSchema = z.object({
  title: z.string().describe("할 일 제목"),
  description: z.string().optional().describe("상세 설명 (선택사항)"),
  due_date: z.string().optional().describe("마감일 (YYYY-MM-DD 형식)"),
  due_time: z.string().optional().describe("마감 시간 (HH:mm 형식, 24시간제)"),
  priority: z.enum(["high", "medium", "low"]).describe("우선순위"),
  category: z.string().describe("카테고리 (업무, 개인, 건강, 학습, 기타 중 하나)"),
});

/**
 * 입력 텍스트 전처리 함수
 */
function preprocessInput(text: string): string {
  // 1. 앞뒤 공백 제거
  let processed = text.trim();

  // 2. 연속된 공백을 하나로 통합
  processed = processed.replace(/\s+/g, " ");

  // 3. 대소문자 정규화 (한글은 영향 없음, 영문만 처리)
  // 한글 입력이 주류이므로 대소문자 정규화는 선택적으로 적용
  // 필요시 processed = processed.toLowerCase() 추가 가능

  return processed;
}

/**
 * 입력 검증 함수
 */
function validateInput(text: string): { isValid: boolean; error?: string } {
  // 1. 빈 문자열 체크
  if (!text || typeof text !== "string") {
    return {
      isValid: false,
      error: "자연어 입력이 필요합니다.",
    };
  }

  const trimmed = text.trim();

  if (trimmed.length === 0) {
    return {
      isValid: false,
      error: "자연어 입력이 필요합니다.",
    };
  }

  // 2. 최소 길이 제한 (2자)
  if (trimmed.length < 2) {
    return {
      isValid: false,
      error: "입력은 최소 2자 이상이어야 합니다.",
    };
  }

  // 3. 최대 길이 제한 (500자)
  if (trimmed.length > 500) {
    return {
      isValid: false,
      error: "입력은 500자 이하로 입력해주세요.",
    };
  }

  // 4. 특수 문자나 이모지 체크 (경고만, 차단하지는 않음)
  // 이모지나 특수 문자가 포함되어 있어도 AI가 처리할 수 있도록 허용
  // 단, 완전히 특수 문자만 있는 경우는 차단
  const hasValidContent = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F\w\s]/.test(trimmed);
  if (!hasValidContent) {
    return {
      isValid: false,
      error: "유효한 텍스트를 입력해주세요.",
    };
  }

  return { isValid: true };
}

/**
 * 후처리 함수 - AI 응답 데이터 검증 및 정규화
 */
function postprocessResult(
  object: z.infer<typeof ParsedTodoSchema>,
  currentDate: string
): z.infer<typeof ParsedTodoSchema> {
  // 1. 제목 자동 조정
  let title = object.title.trim();
  if (title.length === 0) {
    title = "할 일";
  } else if (title.length > 100) {
    // 제목이 너무 길면 100자로 제한
    title = title.substring(0, 97) + "...";
  } else if (title.length < 1) {
    title = "할 일";
  }

  // 2. 설명 정규화
  let description = object.description?.trim();
  if (description && description.length > 500) {
    description = description.substring(0, 497) + "...";
  }

  // 3. 날짜가 과거인지 확인
  let dueDate = object.due_date;
  if (dueDate) {
    const dueDateObj = new Date(dueDate);
    const currentDateObj = new Date(currentDate);
    // 날짜만 비교 (시간 제외)
    dueDateObj.setHours(0, 0, 0, 0);
    currentDateObj.setHours(0, 0, 0, 0);

    if (dueDateObj < currentDateObj) {
      // 과거 날짜인 경우 오늘 날짜로 변경
      dueDate = currentDate;
    }
  }

  // 4. 시간 형식 검증
  let dueTime = object.due_time;
  if (dueTime) {
    // HH:mm 형식 검증
    const timeRegex = /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(dueTime)) {
      dueTime = "09:00"; // 기본값
    }
  } else {
    dueTime = "09:00"; // 기본값
  }

  // 5. 필수 필드 기본값 설정
  const priority = object.priority || "medium";
  const category = object.category || "기타";

  return {
    title,
    description,
    due_date: dueDate,
    due_time: dueTime,
    priority,
    category,
  };
}

/**
 * 자연어 입력을 구조화된 할 일 데이터로 변환하는 API
 */
export async function POST(request: NextRequest) {
  try {
    // 요청 본문 파싱
    let requestBody;
    try {
      requestBody = await request.json();
    } catch (error) {
      return NextResponse.json(
        { error: "잘못된 요청 형식입니다. JSON 형식으로 입력해주세요." },
        { status: 400 }
      );
    }

    const { text } = requestBody;

    // 입력 검증
    const validation = validateInput(text);
    if (!validation.isValid) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400 }
      );
    }

    // 전처리
    const preprocessedText = preprocessInput(text);

    // 환경 변수 확인
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      console.error("GOOGLE_GENERATIVE_AI_API_KEY가 설정되지 않았습니다.");
      return NextResponse.json(
        { error: "AI 서비스 설정 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    // 현재 날짜/시간 정보를 프롬프트에 포함
    const now = new Date();
    const currentDate = now.toISOString().split("T")[0]; // YYYY-MM-DD
    const currentTime = now.toTimeString().split(" ")[0].slice(0, 5); // HH:mm
    const tomorrowDate = getTomorrowDate();
    const dayAfterTomorrowDate = getDayAfterTomorrowDate();
    const thisWeekFridayDate = getThisWeekFridayDate();
    const nextMondayDate = getNextMondayDate();

    // Gemini API를 사용하여 자연어를 구조화된 데이터로 변환
    const { object } = await generateObject({
      model: google("gemini-2.5-flash"),
      schema: ParsedTodoSchema,
      prompt: `다음 자연어 입력을 할 일 데이터로 JSON 형식으로 변환해주세요.

현재 날짜: ${currentDate}
현재 시간: ${currentTime}

자연어 입력: "${preprocessedText}"

=== 변환 규칙 ===

1. 제목(title): 
   - 핵심 할 일 내용을 간결하게 추출 (50자 이하)
   - 불필요한 시간, 날짜 표현은 제거

2. 설명(description): 
   - 상세 정보가 있으면 포함 (선택사항)
   - 제목에 포함된 내용과 중복되지 않도록 주의

3. 마감일(due_date) - YYYY-MM-DD 형식:
   - "오늘" → ${currentDate}
   - "내일" → ${tomorrowDate}
   - "모레" → ${dayAfterTomorrowDate}
   - "이번 주 금요일" → ${thisWeekFridayDate} (가장 가까운 금요일)
   - "다음 주 월요일" → ${nextMondayDate}
   - "다음 주", "3일 후" 등의 상대적 표현을 절대 날짜로 정확히 변환
   - 날짜가 명시되지 않으면 null 반환

4. 마감 시간(due_time) - HH:mm 형식 (24시간제):
   - "아침" → 09:00
   - "점심" → 12:00
   - "오후" → 14:00
   - "저녁" → 18:00
   - "밤" → 21:00
   - "오후 3시", "15:00" 등의 구체적 시간은 그대로 변환
   - 시간이 명시되지 않으면 "09:00"을 기본값으로 사용

5. 우선순위(priority):
   - "high": "급하게", "중요한", "빨리", "꼭", "반드시" 등의 키워드가 있으면
   - "medium": "보통", "적당히" 등의 키워드가 있거나 키워드가 없으면
   - "low": "여유롭게", "천천히", "언젠가" 등의 키워드가 있으면
   - 기본값: "medium"

6. 카테고리(category):
   - "업무": "회의", "보고서", "프로젝트", "업무" 등의 키워드
   - "개인": "쇼핑", "친구", "가족", "개인" 등의 키워드
   - "건강": "운동", "병원", "건강", "요가" 등의 키워드
   - "학습": "공부", "책", "강의", "학습" 등의 키워드
   - "기타": 위 카테고리에 해당하지 않으면
   - 판단이 어려우면 "기타" 사용

=== 출력 형식 ===
반드시 JSON 형식으로 응답해야 합니다. 다음 형식을 정확히 따르세요:
{
  "title": "할 일 제목",
  "description": "상세 설명 (선택사항)",
  "due_date": "YYYY-MM-DD",
  "due_time": "HH:mm",
  "priority": "high|medium|low",
  "category": "업무|개인|건강|학습|기타"
}

=== 예시 ===
입력: "내일 오후 3시까지 중요한 팀 회의 준비하기"
출력: {"title": "팀 회의 준비", "due_date": "${tomorrowDate}", "due_time": "15:00", "priority": "high", "category": "업무"}

입력: "다음 주 월요일 점심까지 보고서 작성"
출력: {"title": "보고서 작성", "due_date": "${nextMondayDate}", "due_time": "12:00", "priority": "medium", "category": "업무"}

입력: "모레 저녁에 친구 만나기"
출력: {"title": "친구 만나기", "due_date": "${dayAfterTomorrowDate}", "due_time": "18:00", "priority": "medium", "category": "개인"}

입력: "이번 주 금요일 아침에 운동하기"
출력: {"title": "운동하기", "due_date": "${thisWeekFridayDate}", "due_time": "09:00", "priority": "medium", "category": "건강"}`,
    });

    // 후처리 - AI 응답 데이터 검증 및 정규화
    const postprocessed = postprocessResult(object, currentDate);

    // 카테고리 검증 및 정규화
    const validCategories = ["업무", "개인", "건강", "학습", "기타"];
    const normalizedCategory = validCategories.includes(postprocessed.category)
      ? postprocessed.category
      : "기타";

    // due_date와 due_time을 결합하여 datetime-local 형식으로 변환
    let dueDateTime: string | undefined = undefined;
    if (postprocessed.due_date) {
      // YYYY-MM-DD와 HH:mm을 결합하여 datetime-local 형식으로 변환
      dueDateTime = `${postprocessed.due_date}T${postprocessed.due_time}`;
    }

    // 최종 응답 데이터 구성
    const result = {
      title: postprocessed.title,
      description: postprocessed.description || undefined,
      due_date: dueDateTime,
      priority: postprocessed.priority,
      category: normalizedCategory,
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error("AI 할 일 파싱 오류:", error);

    // 에러 타입에 따른 처리
    if (error instanceof Error) {
      const errorMessage = error.message.toLowerCase();

      // 400: 잘못된 입력
      if (
        errorMessage.includes("invalid") ||
        errorMessage.includes("validation") ||
        errorMessage.includes("parse")
      ) {
        return NextResponse.json(
          {
            error: "입력 형식이 올바르지 않습니다. 다시 입력해주세요.",
          },
          { status: 400 }
        );
      }

      // 429: API 호출 한도 초과
      if (
        errorMessage.includes("quota") ||
        errorMessage.includes("rate limit") ||
        errorMessage.includes("too many requests") ||
        errorMessage.includes("429")
      ) {
        return NextResponse.json(
          {
            error: "AI 서비스 사용량이 초과되었습니다. 잠시 후 다시 시도해주세요.",
          },
          { status: 429 }
        );
      }

      // 500: AI 처리 실패
      if (errorMessage.includes("api key") || errorMessage.includes("authentication")) {
        return NextResponse.json(
          {
            error: "AI 서비스 인증 오류가 발생했습니다. 관리자에게 문의해주세요.",
          },
          { status: 500 }
        );
      }

      if (errorMessage.includes("timeout") || errorMessage.includes("network")) {
        return NextResponse.json(
          {
            error: "AI 서비스 연결에 실패했습니다. 네트워크를 확인하고 다시 시도해주세요.",
          },
          { status: 500 }
        );
      }
    }

    // 기본 500 오류
    return NextResponse.json(
      {
        error: "할 일을 파싱하는데 실패했습니다. 잠시 후 다시 시도해주세요.",
      },
      { status: 500 }
    );
  }
}

/**
 * 내일 날짜를 YYYY-MM-DD 형식으로 반환
 */
function getTomorrowDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow.toISOString().split("T")[0];
}

/**
 * 모레 날짜를 YYYY-MM-DD 형식으로 반환
 */
function getDayAfterTomorrowDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 2);
  return date.toISOString().split("T")[0];
}

/**
 * 이번 주 금요일 날짜를 YYYY-MM-DD 형식으로 반환 (가장 가까운 금요일)
 */
function getThisWeekFridayDate(): string {
  const date = new Date();
  const day = date.getDay(); // 0 = 일요일, 5 = 금요일
  const diff = day <= 5 ? 5 - day : 5 + (7 - day); // 오늘이 금요일 이전이면 금요일까지, 이후면 다음 주 금요일
  date.setDate(date.getDate() + diff);
  return date.toISOString().split("T")[0];
}

/**
 * 다음 주 월요일 날짜를 YYYY-MM-DD 형식으로 반환
 */
function getNextMondayDate(): string {
  const date = new Date();
  const day = date.getDay();
  const diff = day === 0 ? 1 : 8 - day; // 일요일이면 1일 후, 아니면 다음 월요일까지 남은 일수
  date.setDate(date.getDate() + diff);
  return date.toISOString().split("T")[0];
}

