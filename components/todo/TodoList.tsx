"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { TodoCard } from "@/components/todo/TodoCard";
import { Todo } from "@/types/todo";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";

interface TodoListProps {
  /**
   * 할 일 목록
   */
  todos: Todo[];
  /**
   * 로딩 상태
   */
  isLoading?: boolean;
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
 * 할 일 목록을 표시하는 컴포넌트
 */
const TodoList = ({
  todos,
  isLoading = false,
  onToggleComplete,
  onEdit,
  onDelete,
  className,
}: TodoListProps) => {
  // 로딩 상태 UI
  if (isLoading) {
    return (
      <div className={cn("space-y-4", className)}>
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="space-y-3 p-6 border rounded-xl">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-6 w-16" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 빈 상태 UI
  if (todos.length === 0) {
    return (
      <Empty className={className}>
        <EmptyHeader>
          <EmptyTitle>할 일이 없습니다</EmptyTitle>
          <EmptyDescription>
            새로운 할 일을 추가하여 시작해보세요.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      {todos.map((todo) => (
        <TodoCard
          key={todo.id || `todo-${todo.title}`}
          todo={todo}
          onToggleComplete={onToggleComplete}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
};

export { TodoList };

