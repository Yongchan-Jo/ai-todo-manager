"use client";

import * as React from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import { Calendar, Clock, Tag, Trash2, Edit2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Todo, Priority } from "@/types/todo";

/**
 * 우선순위에 따른 배지 스타일 반환
 */
const getPriorityVariant = (priority: Priority): "default" | "secondary" | "destructive" => {
  switch (priority) {
    case "high":
      return "destructive";
    case "medium":
      return "default";
    case "low":
      return "secondary";
    default:
      return "secondary";
  }
};

/**
 * 우선순위 한글 텍스트 반환
 */
const getPriorityText = (priority: Priority): string => {
  switch (priority) {
    case "high":
      return "높음";
    case "medium":
      return "중간";
    case "low":
      return "낮음";
    default:
      return "중간";
  }
};

/**
 * 날짜 포맷팅 함수
 */
const formatDate = (dateString?: string): string => {
  if (!dateString) return "미정";
  try {
    const date = new Date(dateString);
    return format(date, "yyyy년 MM월 dd일 HH:mm", { locale: ko });
  } catch {
    return dateString;
  }
};

/**
 * 마감일이 지났는지 확인
 */
const isOverdue = (dueDate?: string): boolean => {
  if (!dueDate) return false;
  try {
    const due = new Date(dueDate);
    const now = new Date();
    return due < now && !isNaN(due.getTime());
  } catch {
    return false;
  }
};

interface TodoCardProps {
  /**
   * 할 일 데이터
   */
  todo: Todo;
  /**
   * 완료 상태 변경 핸들러
   */
  onToggleComplete?: (id: string, completed: boolean) => void;
  /**
   * 수정 핸들러
   */
  onEdit?: (todo: Todo) => void;
  /**
   * 삭제 핸들러
   */
  onDelete?: (id: string) => void;
  /**
   * 추가 클래스명
   */
  className?: string;
}

/**
 * 개별 할 일을 표시하는 카드 컴포넌트
 */
const TodoCard = ({
  todo,
  onToggleComplete,
  onEdit,
  onDelete,
  className,
}: TodoCardProps) => {
  const handleToggleComplete = (checked: boolean) => {
    if (todo.id && onToggleComplete) {
      onToggleComplete(todo.id, checked);
    }
  };

  const handleEdit = () => {
    if (onEdit) {
      onEdit(todo);
    }
  };

  const handleDelete = () => {
    if (todo.id && onDelete) {
      onDelete(todo.id);
    }
  };

  const overdue = isOverdue(todo.due_date);
  const isCompleted = todo.completed;

  return (
    <Card
      className={cn(
        "transition-all hover:shadow-md",
        isCompleted && "opacity-60",
        overdue && !isCompleted && "border-destructive/50",
        className
      )}
    >
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 flex-1">
            <Checkbox
              checked={isCompleted}
              onCheckedChange={handleToggleComplete}
              className="mt-1"
              aria-label={isCompleted ? "완료 취소" : "완료 처리"}
            />
            <div className="flex-1 min-w-0">
              <CardTitle
                className={cn(
                  "text-lg font-semibold",
                  isCompleted && "line-through text-muted-foreground"
                )}
              >
                {todo.title}
              </CardTitle>
              {todo.description && (
                <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                  {todo.description}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onEdit && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleEdit}
                aria-label="수정"
              >
                <Edit2 className="size-4" />
              </Button>
            )}
            {onDelete && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleDelete}
                aria-label="삭제"
              >
                <Trash2 className="size-4 text-destructive" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant={getPriorityVariant(todo.priority)}>
            {getPriorityText(todo.priority)}
          </Badge>
          {todo.category && (
            <Badge variant="outline" className="gap-1">
              <Tag className="size-3" />
              {todo.category}
            </Badge>
          )}
          {todo.due_date && (
            <div
              className={cn(
                "flex items-center gap-1 text-muted-foreground",
                overdue && !isCompleted && "text-destructive font-medium"
              )}
            >
              <Clock className="size-3" />
              <span>{formatDate(todo.due_date)}</span>
              {overdue && !isCompleted && (
                <span className="ml-1 text-xs">(지연)</span>
              )}
            </div>
          )}
          <div className="flex items-center gap-1 text-muted-foreground text-xs">
            <Calendar className="size-3" />
            <span>생성: {formatDate(todo.created_date)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export { TodoCard };

