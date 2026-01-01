/**
 * 할 일 관련 타입 정의
 */

/**
 * 우선순위 타입
 */
export type Priority = "high" | "medium" | "low";

/**
 * 할 일 데이터 타입
 */
export interface Todo {
  id?: string;
  title: string;
  description?: string;
  created_date: string;
  due_date?: string;
  priority: Priority;
  category: string;
  completed: boolean;
  user_id?: string;
}

/**
 * 할 일 생성/수정을 위한 폼 데이터 타입
 */
export interface TodoFormData {
  title: string;
  description?: string;
  due_date?: string;
  priority: Priority;
  category: string;
}

