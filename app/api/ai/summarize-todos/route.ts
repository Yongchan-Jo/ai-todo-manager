import { google } from "@ai-sdk/google";
import { generateObject } from "ai";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";

/**
 * AI 요약 응답 스키마
 */
const SummarySchema = z.object({
  summary: z.string().describe("할 일 목록 요약 (완료율 포함)"),
  urgentTasks: z.array(z.string()).describe("긴급한 할 일 목록 (제목만)"),
  insights: z.array(z.string()).describe("인사이트 (시간대별 집중도, 우선순위 분포 등)"),
  recommendations: z.array(z.string()).describe("실행 가능한 추천 사항"),
});

/**
 * 할 일 목록을 분석하여 요약과 인사이트를 제공하는 API
 */
export async function POST(request: NextRequest) {
  try {
    const { todos, period } = await request.json();

    // 입력 검증
    if (!Array.isArray(todos)) {
      return NextResponse.json(
        { error: "할 일 목록이 필요합니다." },
        { status: 400 }
      );
    }

    if (!period || (period !== "today" && period !== "week")) {
      return NextResponse.json(
        { error: "분석 기간이 올바르지 않습니다. 'today' 또는 'week'를 입력해주세요." },
        { status: 400 }
      );
    }

    // 환경 변수 확인
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      console.error("GOOGLE_GENERATIVE_AI_API_KEY가 설정되지 않았습니다.");
      return NextResponse.json(
        { error: "AI 서비스 설정 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    // 할 일 목록이 비어있는 경우
    if (todos.length === 0) {
      return NextResponse.json({
        summary: period === "today" 
          ? "오늘 등록된 할 일이 없습니다." 
          : "이번 주 등록된 할 일이 없습니다.",
        urgentTasks: [],
        insights: ["할 일을 추가하여 시작해보세요!"],
        recommendations: ["새로운 할 일을 추가해보세요."],
      });
    }

    // 통계 계산
    const total = todos.length;
    const completed = todos.filter((todo: { completed: boolean }) => todo.completed).length;
    const completionRate = total > 0 ? ((completed / total) * 100).toFixed(1) : "0";

    // 우선순위별 통계
    const highPriority = todos.filter(
      (todo: { priority: string }) => todo.priority === "high"
    ).length;
    const mediumPriority = todos.filter(
      (todo: { priority: string }) => todo.priority === "medium"
    ).length;
    const lowPriority = todos.filter(
      (todo: { priority: string }) => todo.priority === "low"
    ).length;

    // 우선순위별 완료율 계산
    const highCompleted = todos.filter(
      (todo: { priority: string; completed: boolean }) =>
        todo.priority === "high" && todo.completed
    ).length;
    const mediumCompleted = todos.filter(
      (todo: { priority: string; completed: boolean }) =>
        todo.priority === "medium" && todo.completed
    ).length;
    const lowCompleted = todos.filter(
      (todo: { priority: string; completed: boolean }) =>
        todo.priority === "low" && todo.completed
    ).length;

    const highCompletionRate =
      highPriority > 0 ? ((highCompleted / highPriority) * 100).toFixed(1) : "0";
    const mediumCompletionRate =
      mediumPriority > 0 ? ((mediumCompleted / mediumPriority) * 100).toFixed(1) : "0";
    const lowCompletionRate =
      lowPriority > 0 ? ((lowCompleted / lowPriority) * 100).toFixed(1) : "0";

    // 마감일 관련 통계
    const now = new Date();
    const todosWithDueDate = todos.filter(
      (todo: { due_date?: string }) => todo.due_date
    );
    const overdueTasks = todos.filter(
      (todo: { completed: boolean; due_date?: string }) =>
        !todo.completed && todo.due_date && new Date(todo.due_date) < now
    );
    const onTimeCompleted = todos.filter(
      (todo: { completed: boolean; due_date?: string }) =>
        todo.completed && todo.due_date && new Date(todo.due_date) >= now
    );
    const deadlineComplianceRate =
      todosWithDueDate.length > 0
        ? ((onTimeCompleted.length / todosWithDueDate.length) * 100).toFixed(1)
        : "0";

    // 카테고리별 통계
    const categoryStats: Record<string, { total: number; completed: number }> = {};
    todos.forEach((todo: { category: string; completed: boolean }) => {
      if (!categoryStats[todo.category]) {
        categoryStats[todo.category] = { total: 0, completed: 0 };
      }
      categoryStats[todo.category].total++;
      if (todo.completed) {
        categoryStats[todo.category].completed++;
      }
    });

    // 요일별 분포 분석
    const dayStats: Record<string, number> = {
      일요일: 0,
      월요일: 0,
      화요일: 0,
      수요일: 0,
      목요일: 0,
      금요일: 0,
      토요일: 0,
    };

    todos.forEach((todo: { due_date?: string; completed: boolean }) => {
      if (todo.due_date) {
        try {
          const date = new Date(todo.due_date);
          const dayNames = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
          const dayName = dayNames[date.getDay()];
          if (dayName) {
            dayStats[dayName]++;
          }
        } catch {
          // 날짜 파싱 실패 시 무시
        }
      }
    });

    const mostProductiveDay = Object.entries(dayStats)
      .filter(([_, count]) => count > 0)
      .sort(([_, a], [__, b]) => (b as number) - (a as number))[0]?.[0] || "없음";

    // 완료하기 쉬운 작업 패턴 분석
    const completedTasks = todos.filter((todo: { completed: boolean }) => todo.completed);
    const easyToCompletePatterns = {
      avgPriority:
        completedTasks.length > 0
          ? completedTasks.reduce(
              (sum: number, todo: { priority: string }) =>
                sum + (todo.priority === "high" ? 3 : todo.priority === "medium" ? 2 : 1),
              0
            ) / completedTasks.length
          : 0,
      hasDueDate:
        completedTasks.length > 0
          ? (completedTasks.filter((todo: { due_date?: string }) => todo.due_date).length /
              completedTasks.length) *
            100
          : 0,
    };

    // 시간대별 집중도 분석
    const timeSlots: Record<string, number> = {
      "아침 (09:00-12:00)": 0,
      "오후 (12:00-18:00)": 0,
      "저녁 (18:00-21:00)": 0,
      "밤 (21:00-24:00)": 0,
      "시간 미지정": 0,
    };

    todos.forEach((todo: { due_date?: string }) => {
      if (!todo.due_date) {
        timeSlots["시간 미지정"]++;
        return;
      }

      try {
        const date = new Date(todo.due_date);
        const hour = date.getHours();

        if (hour >= 9 && hour < 12) {
          timeSlots["아침 (09:00-12:00)"]++;
        } else if (hour >= 12 && hour < 18) {
          timeSlots["오후 (12:00-18:00)"]++;
        } else if (hour >= 18 && hour < 21) {
          timeSlots["저녁 (18:00-21:00)"]++;
        } else if (hour >= 21) {
          timeSlots["밤 (21:00-24:00)"]++;
        } else {
          timeSlots["시간 미지정"]++;
        }
      } catch {
        timeSlots["시간 미지정"]++;
      }
    });

    // 가장 집중도가 높은 시간대 찾기
    const mostFocusedTime = Object.entries(timeSlots)
      .filter(([_, count]) => count > 0)
      .sort(([_, a], [__, b]) => (b as number) - (a as number))[0]?.[0] || "시간 미지정";

    // 마감일이 임박한 할 일 찾기 (미완료, due_date가 있는 것)
    const urgentTasks = todos
      .filter(
        (todo: { completed: boolean; due_date?: string; priority: string }) =>
          !todo.completed &&
          todo.due_date &&
          (new Date(todo.due_date) <= new Date(now.getTime() + 24 * 60 * 60 * 1000) ||
            todo.priority === "high")
      )
      .map((todo: { title: string }) => todo.title)
      .slice(0, 5); // 최대 5개

    // 자주 미루는 작업 유형 분석
    const postponedTasks = overdueTasks.map(
      (todo: { category: string; priority: string }) => ({
        category: todo.category,
        priority: todo.priority,
      })
    );
    const postponedCategoryCount: Record<string, number> = {};
    postponedTasks.forEach((task) => {
      postponedCategoryCount[task.category] = (postponedCategoryCount[task.category] || 0) + 1;
    });
    const mostPostponedCategory = Object.entries(postponedCategoryCount)
      .sort(([_, a], [__, b]) => b - a)[0]?.[0] || "없음";

    // Gemini API를 사용하여 요약 생성
    const { object } = await generateObject({
      model: google("gemini-2.5-flash"),
      schema: SummarySchema,
      prompt: `당신은 할 일 관리 전문가입니다. 다음 할 일 목록을 심층 분석하여 사용자에게 실용적이고 동기부여가 되는 인사이트를 제공해주세요.

=== 분석 기간 ===
${period === "today" ? "오늘 (당일)" : "이번 주 (주간)"}

=== 핵심 통계 ===
**전체 현황**
- 총 할 일 수: ${total}개
- 완료된 할 일: ${completed}개
- 전체 완료율: ${completionRate}%

**우선순위별 완료 패턴**
- 높은 우선순위: ${highPriority}개 중 ${highCompleted}개 완료 (${highCompletionRate}%)
- 중간 우선순위: ${mediumPriority}개 중 ${mediumCompleted}개 완료 (${mediumCompletionRate}%)
- 낮은 우선순위: ${lowPriority}개 중 ${lowCompleted}개 완료 (${lowCompletionRate}%)

**시간 관리 분석**
- 마감일이 있는 할 일: ${todosWithDueDate.length}개
- 마감일 준수율: ${deadlineComplianceRate}% (마감일 전 완료)
- 연기된 할 일: ${overdueTasks.length}개 (마감일이 지났지만 미완료)
- 가장 집중도가 높은 시간대: ${mostFocusedTime}
- 가장 생산적인 요일: ${mostProductiveDay}

**생산성 패턴**
- 완료된 작업의 평균 우선순위 점수: ${easyToCompletePatterns.avgPriority.toFixed(1)}/3
- 완료된 작업 중 마감일이 있는 비율: ${easyToCompletePatterns.hasDueDate.toFixed(1)}%
- 자주 미루는 카테고리: ${mostPostponedCategory}

**카테고리별 완료율**
${Object.entries(categoryStats)
  .map(
    ([category, stats]) =>
      `- ${category}: ${stats.total}개 중 ${stats.completed}개 완료 (${
        stats.total > 0 ? ((stats.completed / stats.total) * 100).toFixed(1) : "0"
      }%)`
  )
  .join("\n")}

**긴급 상황**
- 긴급한 할 일: ${urgentTasks.length}개

=== 할 일 상세 목록 ===
${todos
  .map(
    (todo: {
      title: string;
      completed: boolean;
      priority: string;
      due_date?: string;
      category: string;
      created_date: string;
    }) => {
      const status = todo.completed ? "✅ 완료" : "⏳ 미완료";
      const dueDate = todo.due_date
        ? new Date(todo.due_date).toLocaleDateString("ko-KR")
        : "마감일 없음";
      const isOverdue =
        !todo.completed && todo.due_date && new Date(todo.due_date) < now ? "⚠️ 연기됨" : "";
      return `- ${todo.title} | ${status} ${isOverdue} | 우선순위: ${todo.priority} | 카테고리: ${todo.category} | 마감일: ${dueDate}`;
    }
  )
  .join("\n")}

=== 분석 요구사항 ===

**1. summary (요약)**
${period === "today" 
  ? "- 오늘의 집중도와 생산성을 한 문장으로 요약" 
  : "- 이번 주 전체 진행 상황을 완료율과 주요 성과를 포함하여 요약"}
- 완료율 수치를 자연스럽게 포함
- 긍정적인 톤으로 작성 (예: "총 8개의 할 일 중 5개를 완료하셨어요! (62.5%)")

**2. urgentTasks (긴급한 할 일)**
- 마감일이 임박하거나 높은 우선순위인 미완료 할 일 제목만 나열
- 최대 5개까지, 이미 계산된 ${urgentTasks.length}개 포함 가능

**3. insights (인사이트) - 3-4개 제공**
다음 항목들을 포함하되, ${period === "today" ? "당일 집중도" : "주간 패턴"}에 맞게 분석:

**완료율 분석:**
- 우선순위별 완료 패턴의 특징 (어떤 우선순위에서 완료율이 높은지/낮은지)
- 카테고리별 완료 패턴 (어떤 카테고리에서 생산성이 높은지)
${period === "week" ? "- 이전 기간 대비 개선도가 있다면 언급 (데이터가 없으면 생략)" : ""}

**시간 관리 분석:**
- 마감일 준수율 평가 (${deadlineComplianceRate}% 기준)
- 연기된 할 일 패턴 (${overdueTasks.length}개 연기, ${mostPostponedCategory} 카테고리에서 자주 연기)
- 시간대별 업무 집중도 분포 (${mostFocusedTime}에 집중)

**생산성 패턴:**
- 가장 생산적인 요일과 시간대 (${mostProductiveDay}, ${mostFocusedTime})
- 완료하기 쉬운 작업의 공통 특징 (마감일 유무, 우선순위 등)
- 자주 미루는 작업 유형 (${mostPostponedCategory} 카테고리)

**4. recommendations (추천 사항) - 3-4개 제공**
구체적이고 실행 가능한 추천을 제시하세요:

**시간 관리 팁:**
- 마감일 준수율 개선을 위한 구체적 방법
- 연기된 할 일 처리 전략
- 시간대별 작업 분산 전략 (${mostFocusedTime} 활용)

**우선순위 조정 및 일정 재배치:**
- 우선순위별 완료율 차이를 고려한 조정 제안
- 긴급한 할 일 우선 처리 계획
- 업무 과부하를 줄이는 분산 전략

**생산성 향상:**
- 생산적인 요일/시간대 활용 방법
- 완료하기 쉬운 작업 패턴을 다른 작업에 적용하는 방법
- 자주 미루는 작업 유형에 대한 대처법

${period === "week" ? "**다음 주 계획:**\n- 이번 주 패턴을 바탕으로 한 다음 주 계획 제안" : "**남은 할 일 우선순위:**\n- 오늘 남은 시간을 효율적으로 활용하는 방법"}

=== 작성 규칙 ===

**긍정적인 피드백:**
- 사용자가 잘하고 있는 부분을 먼저 강조 (완료율이 높으면 칭찬, 우선순위 관리가 잘 되면 인정)
- 개선점을 격려하는 톤으로 제시 ("더 나아질 수 있어요" vs "개선이 필요해요")
- 동기부여 메시지 포함 ("잘하고 계세요!", "계속 이렇게 하시면 목표 달성 가능해요!")

**기간별 차별화:**
${period === "today" 
  ? "- 당일 집중도와 남은 할 일의 우선순위에 집중\n- 오늘 남은 시간을 효율적으로 활용하는 방법 제시" 
  : "- 주간 패턴 분석에 집중 (요일별, 시간대별 패턴)\n- 다음 주 계획 수립을 위한 제안 포함"}

**문체:**
- 자연스럽고 친근한 한국어 문장
- 사용자를 "님" 또는 "당신"으로 호칭
- 구체적이고 실행 가능한 표현 사용
- 숫자와 통계를 자연스럽게 문장에 녹여내기
- 사용자가 바로 실천할 수 있는 액션 아이템 제공

**구조:**
- 각 인사이트와 추천은 독립적인 문장으로 작성
- 너무 길지 않게 핵심만 전달 (각 항목 1-2문장)
- 전문 용어보다는 일상 언어 사용`,
    });

    return NextResponse.json(object);
  } catch (error) {
    console.error("AI 요약 생성 오류:", error);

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
            error: "입력 형식이 올바르지 않습니다. 다시 시도해주세요.",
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
        error: "요약을 생성하는데 실패했습니다. 잠시 후 다시 시도해주세요.",
      },
      { status: 500 }
    );
  }
}

