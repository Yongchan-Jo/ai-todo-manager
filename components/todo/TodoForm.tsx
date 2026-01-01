"use client";

import * as React from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Todo, TodoFormData, Priority } from "@/types/todo";
import { Sparkles } from "lucide-react";

/**
 * 우선순위 옵션
 */
const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: "high", label: "높음" },
  { value: "medium", label: "중간" },
  { value: "low", label: "낮음" },
];

/**
 * 카테고리 옵션
 */
const CATEGORY_OPTIONS: string[] = ["업무", "개인", "건강", "학습", "기타"];

interface TodoFormProps {
  /**
   * 초기 할 일 데이터 (수정 모드일 때 사용)
   */
  initialData?: Todo;
  /**
   * 폼 제출 핸들러
   */
  onSubmit: (data: TodoFormData) => void | Promise<void>;
  /**
   * 취소 핸들러
   */
  onCancel?: () => void;
  /**
   * 로딩 상태
   */
  isLoading?: boolean;
  /**
   * 추가 클래스명
   */
  className?: string;
}

/**
 * 할 일 추가/편집 폼 컴포넌트
 */
const TodoForm = ({
  initialData,
  onSubmit,
  onCancel,
  isLoading = false,
  className,
}: TodoFormProps) => {
  const [formData, setFormData] = React.useState<TodoFormData>({
    title: initialData?.title || "",
    description: initialData?.description || "",
    due_date: initialData?.due_date
      ? format(new Date(initialData.due_date), "yyyy-MM-dd'T'HH:mm")
      : "",
    priority: initialData?.priority || "medium",
    category: initialData?.category || "업무",
  });

  const [errors, setErrors] = React.useState<Partial<Record<keyof TodoFormData, string>>>({});
  const [aiInput, setAiInput] = React.useState<string>("");
  const [isParsing, setIsParsing] = React.useState<boolean>(false);
  const [aiError, setAiError] = React.useState<string | null>(null);

  /**
   * 폼 데이터 업데이트 핸들러
   */
  const handleChange = (
    field: keyof TodoFormData,
    value: string | Priority
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // 에러가 있으면 제거
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  /**
   * 폼 유효성 검사
   */
  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof TodoFormData, string>> = {};

    if (!formData.title.trim()) {
      newErrors.title = "제목을 입력해주세요.";
    }

    if (formData.title.length > 100) {
      newErrors.title = "제목은 100자 이하로 입력해주세요.";
    }

    if (formData.description && formData.description.length > 500) {
      newErrors.description = "설명은 500자 이하로 입력해주세요.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /**
   * AI 자연어 파싱 핸들러
   */
  const handleAiParse = async () => {
    if (!aiInput.trim()) {
      setAiError("자연어 입력을 입력해주세요.");
      return;
    }

    setIsParsing(true);
    setAiError(null);

    try {
      const response = await fetch("/api/ai/parse-todo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text: aiInput }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "AI 파싱에 실패했습니다.");
      }

      const parsedData = await response.json();

      // 파싱된 데이터로 폼 채우기
      setFormData({
        title: parsedData.title || "",
        description: parsedData.description || "",
        due_date: parsedData.due_date || "",
        priority: parsedData.priority || "medium",
        category: parsedData.category || "업무",
      });

      // AI 입력 필드 초기화
      setAiInput("");
    } catch (error) {
      console.error("AI 파싱 오류:", error);
      setAiError(
        error instanceof Error ? error.message : "AI 파싱에 실패했습니다. 다시 시도해주세요."
      );
    } finally {
      setIsParsing(false);
    }
  };

  /**
   * 폼 제출 핸들러
   */
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!validate()) {
      return;
    }

    try {
      await onSubmit(formData);
      // 성공 시 폼 초기화 (새로 추가하는 경우만)
      if (!initialData) {
        setFormData({
          title: "",
          description: "",
          due_date: "",
          priority: "medium",
          category: "업무",
        });
        setAiInput("");
      }
    } catch (error) {
      console.error("할 일 저장 중 오류 발생:", error);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={cn("space-y-6", className)}>
      {/* AI 자연어 입력 (수정 모드가 아닐 때만 표시) */}
      {!initialData && (
        <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-4">
          <Label htmlFor="ai-input" className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            AI로 할 일 생성
          </Label>
          <div className="flex gap-2">
            <Input
              id="ai-input"
              value={aiInput}
              onChange={(e) => {
                setAiInput(e.target.value);
                setAiError(null);
              }}
              placeholder="예: 내일 오후 3시까지 중요한 팀 회의 준비하기"
              disabled={isParsing || isLoading}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleAiParse();
                }
              }}
              className="flex-1"
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleAiParse}
              disabled={isParsing || isLoading || !aiInput.trim()}
              className="shrink-0"
            >
              {isParsing ? "변환 중..." : "변환"}
            </Button>
          </div>
          {aiError && (
            <p className="text-sm text-destructive">{aiError}</p>
          )}
          <p className="text-xs text-muted-foreground">
            자연어로 할 일을 입력하면 자동으로 제목, 마감일, 우선순위, 카테고리를 추출합니다.
          </p>
        </div>
      )}

      {/* 제목 */}
      <div className="space-y-2">
        <Label htmlFor="title">
          제목 <span className="text-destructive">*</span>
        </Label>
        <Input
          id="title"
          value={formData.title}
          onChange={(e) => handleChange("title", e.target.value)}
          placeholder="할 일 제목을 입력하세요"
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? "title-error" : undefined}
          disabled={isLoading}
        />
        {errors.title && (
          <p id="title-error" className="text-sm text-destructive">
            {errors.title}
          </p>
        )}
      </div>

      {/* 설명 */}
      <div className="space-y-2">
        <Label htmlFor="description">설명</Label>
        <Textarea
          id="description"
          value={formData.description}
          onChange={(e) => handleChange("description", e.target.value)}
          placeholder="상세 설명을 입력하세요 (선택사항)"
          rows={4}
          aria-invalid={!!errors.description}
          aria-describedby={errors.description ? "description-error" : undefined}
          disabled={isLoading}
        />
        {errors.description && (
          <p id="description-error" className="text-sm text-destructive">
            {errors.description}
          </p>
        )}
      </div>

      {/* 마감일 */}
      <div className="space-y-2">
        <Label htmlFor="due_date">마감일</Label>
        <Input
          id="due_date"
          type="datetime-local"
          value={formData.due_date}
          onChange={(e) => handleChange("due_date", e.target.value)}
          disabled={isLoading}
        />
      </div>

      {/* 우선순위 */}
      <div className="space-y-2">
        <Label htmlFor="priority">우선순위</Label>
        <Select
          value={formData.priority}
          onValueChange={(value) => handleChange("priority", value as Priority)}
          disabled={isLoading}
        >
          <SelectTrigger id="priority">
            <SelectValue placeholder="우선순위를 선택하세요" />
          </SelectTrigger>
          <SelectContent>
            {PRIORITY_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* 카테고리 */}
      <div className="space-y-2">
        <Label htmlFor="category">카테고리</Label>
        <Select
          value={formData.category}
          onValueChange={(value) => handleChange("category", value)}
          disabled={isLoading}
        >
          <SelectTrigger id="category">
            <SelectValue placeholder="카테고리를 선택하세요" />
          </SelectTrigger>
          <SelectContent>
            {CATEGORY_OPTIONS.map((category) => (
              <SelectItem key={category} value={category}>
                {category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* 버튼 */}
      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isLoading}
          >
            취소
          </Button>
        )}
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "저장 중..." : initialData ? "수정" : "추가"}
        </Button>
      </div>
    </form>
  );
};

export { TodoForm };

