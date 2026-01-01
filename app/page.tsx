"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Search,
  LogOut,
  User,
  Filter,
  ArrowUpDown,
  Sparkles,
  Loader2,
  Lightbulb,
  Target,
  Calendar,
  TrendingUp,
  AlertCircle,
  RefreshCw,
  Clock,
  BarChart3,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { TodoForm } from "@/components/todo/TodoForm";
import { TodoList } from "@/components/todo/TodoList";
import { Todo, TodoFormData, Priority } from "@/types/todo";
import { createClient } from "@/lib/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * 정렬 옵션 타입
 */
type SortOption = "priority" | "due_date" | "created_date" | "title";

/**
 * 상태 필터 타입
 */
type StatusFilter = "all" | "active" | "completed" | "overdue";

/**
 * 메인 페이지 컴포넌트
 */
const HomePage = () => {
  const router = useRouter();
  const supabase = createClient();
  const [todos, setTodos] = React.useState<Todo[]>([]);
  const [user, setUser] = React.useState<{
    email: string;
    name: string;
    id: string;
  } | null>(null);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [isLoadingUser, setIsLoadingUser] = React.useState(true);
  const [isLoadingTodos, setIsLoadingTodos] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [priorityFilter, setPriorityFilter] = React.useState<Priority | "all">("all");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");
  const [sortBy, setSortBy] = React.useState<SortOption>("created_date");
  const [editingTodo, setEditingTodo] = React.useState<Todo | undefined>(undefined);
  const [deleteTodoId, setDeleteTodoId] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  
  // AI 요약 관련 상태
  const [summaryData, setSummaryData] = React.useState<{
    summary: string;
    urgentTasks: string[];
    insights: string[];
    recommendations: string[];
  } | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = React.useState(false);
  const [summaryPeriod, setSummaryPeriod] = React.useState<"today" | "week">("today");
  const [summaryError, setSummaryError] = React.useState<string | null>(null);

  /**
   * 오류 메시지 자동 숨김
   */
  React.useEffect(() => {
    if (errorMessage) {
      const timer = setTimeout(() => {
        setErrorMessage(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [errorMessage]);

  /**
   * 할 일 목록 조회
   */
  const fetchTodos = React.useCallback(async () => {
    if (!user?.id) return;

    setIsLoadingTodos(true);
    setErrorMessage(null);

    try {
      const { data, error } = await supabase
        .from("todos")
        .select("*")
        .eq("user_id", user.id)
        .order("created_date", { ascending: false });

      if (error) {
        console.error("할 일 목록 조회 오류:", error);
        setErrorMessage("할 일 목록을 불러오는데 실패했습니다.");
        return;
      }

      // Supabase 데이터를 Todo 타입으로 변환
      const todosData: Todo[] =
        data?.map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description || undefined,
          created_date: item.created_date,
          due_date: item.due_date || undefined,
          priority: item.priority as Priority,
          category: item.category,
          completed: item.completed,
          user_id: item.user_id,
        })) || [];

      setTodos(todosData);
    } catch (error) {
      console.error("할 일 목록 조회 오류:", error);
      setErrorMessage("할 일 목록을 불러오는데 실패했습니다.");
    } finally {
      setIsLoadingTodos(false);
    }
  }, [user?.id, supabase]);

  /**
   * 검색, 필터, 정렬이 적용된 할 일 목록 반환
   */
  const filteredAndSortedTodos = React.useMemo(() => {
    let filtered = [...todos];

    // 검색 필터 (제목만 검색)
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((todo) =>
        todo.title.toLowerCase().includes(query)
      );
    }

    // 우선순위 필터
    if (priorityFilter !== "all") {
      filtered = filtered.filter((todo) => todo.priority === priorityFilter);
    }

    // 상태 필터
    if (statusFilter === "active") {
      filtered = filtered.filter((todo) => !todo.completed);
    } else if (statusFilter === "completed") {
      filtered = filtered.filter((todo) => todo.completed);
    } else if (statusFilter === "overdue") {
      const now = new Date();
      filtered = filtered.filter(
        (todo) =>
          !todo.completed &&
          todo.due_date &&
          new Date(todo.due_date) < now
      );
    }

    // 정렬
    filtered.sort((a, b) => {
      switch (sortBy) {
        case "priority": {
          const priorityOrder: Record<Priority, number> = {
            high: 3,
            medium: 2,
            low: 1,
          };
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        }
        case "due_date": {
          if (!a.due_date && !b.due_date) return 0;
          if (!a.due_date) return 1;
          if (!b.due_date) return -1;
          return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
        }
        case "title": {
          return a.title.localeCompare(b.title, "ko");
        }
        case "created_date":
        default:
          return (
            new Date(b.created_date).getTime() - new Date(a.created_date).getTime()
          );
      }
    });

    return filtered;
  }, [todos, searchQuery, priorityFilter, statusFilter, sortBy]);

  /**
   * 할 일 추가 핸들러
   */
  const handleAddTodo = async (data: TodoFormData) => {
    if (!user?.id) {
      setErrorMessage("로그인이 필요합니다.");
      return;
    }

    setErrorMessage(null);

    try {
      const { data: newTodo, error } = await supabase
        .from("todos")
        .insert({
          user_id: user.id,
          title: data.title,
          description: data.description || null,
          due_date: data.due_date || null,
          priority: data.priority,
          category: data.category,
          completed: false,
        })
        .select()
        .single();

      if (error) {
        console.error("할 일 생성 오류:", error);
        setErrorMessage("할 일을 생성하는데 실패했습니다.");
        return;
      }

      // 목록 새로고침
      await fetchTodos();
      setEditingTodo(undefined);
    } catch (error) {
      console.error("할 일 생성 오류:", error);
      setErrorMessage("할 일을 생성하는데 실패했습니다.");
    }
  };

  /**
   * 할 일 수정 핸들러
   */
  const handleEditTodo = async (data: TodoFormData) => {
    if (!editingTodo?.id || !user?.id) {
      setErrorMessage("수정할 수 없습니다.");
      return;
    }

    setErrorMessage(null);

    try {
      const { error } = await supabase
        .from("todos")
        .update({
          title: data.title,
          description: data.description || null,
          due_date: data.due_date || null,
          priority: data.priority,
          category: data.category,
        })
        .eq("id", editingTodo.id)
        .eq("user_id", user.id); // 본인 소유만 수정 가능

      if (error) {
        console.error("할 일 수정 오류:", error);
        setErrorMessage("할 일을 수정하는데 실패했습니다.");
        return;
      }

      // 목록 새로고침
      await fetchTodos();
      setEditingTodo(undefined);
    } catch (error) {
      console.error("할 일 수정 오류:", error);
      setErrorMessage("할 일을 수정하는데 실패했습니다.");
    }
  };

  /**
   * 할 일 삭제 확인 핸들러
   */
  const handleDeleteClick = (id: string) => {
    setDeleteTodoId(id);
  };

  /**
   * 할 일 삭제 실행 핸들러
   */
  const handleDeleteConfirm = async () => {
    if (!deleteTodoId || !user?.id) {
      setDeleteTodoId(null);
      return;
    }

    setErrorMessage(null);

    try {
      const { error } = await supabase
        .from("todos")
        .delete()
        .eq("id", deleteTodoId)
        .eq("user_id", user.id); // 본인 소유만 삭제 가능

      if (error) {
        console.error("할 일 삭제 오류:", error);
        setErrorMessage("할 일을 삭제하는데 실패했습니다.");
        setDeleteTodoId(null);
        return;
      }

      // 목록 새로고침
      await fetchTodos();
      setDeleteTodoId(null);
    } catch (error) {
      console.error("할 일 삭제 오류:", error);
      setErrorMessage("할 일을 삭제하는데 실패했습니다.");
      setDeleteTodoId(null);
    }
  };

  /**
   * 할 일 완료 상태 토글 핸들러
   */
  const handleToggleComplete = async (id: string, completed: boolean) => {
    if (!user?.id) {
      setErrorMessage("로그인이 필요합니다.");
      return;
    }

    setErrorMessage(null);

    try {
      const { error } = await supabase
        .from("todos")
        .update({ completed })
        .eq("id", id)
        .eq("user_id", user.id); // 본인 소유만 수정 가능

      if (error) {
        console.error("할 일 상태 변경 오류:", error);
        setErrorMessage("할 일 상태를 변경하는데 실패했습니다.");
        return;
      }

      // 목록 새로고침
      await fetchTodos();
    } catch (error) {
      console.error("할 일 상태 변경 오류:", error);
      setErrorMessage("할 일 상태를 변경하는데 실패했습니다.");
    }
  };

  /**
   * 할 일 수정 시작 핸들러
   */
  const handleStartEdit = (todo: Todo) => {
    setEditingTodo(todo);
    // 폼 영역으로 스크롤 (모바일 대응)
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /**
   * 폼 취소 핸들러
   */
  const handleCancelForm = () => {
    setEditingTodo(undefined);
  };

  /**
   * 요약 텍스트에서 완료율 추출
   */
  const extractCompletionRate = (summary: string): number => {
    const match = summary.match(/(\d+\.?\d*)%/);
    return match ? parseFloat(match[1]) : 0;
  };

  /**
   * 오늘의 남은 할 일 목록 가져오기
   */
  const getTodayRemainingTodos = (): Todo[] => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return todos.filter(
      (todo) =>
        !todo.completed &&
        new Date(todo.created_date) >= startOfDay &&
        (!todo.due_date || new Date(todo.due_date) >= startOfDay)
    );
  };

  /**
   * AI 요약 생성 핸들러
   */
  const handleGenerateSummary = async (period: "today" | "week") => {
    if (!user?.id || todos.length === 0) {
      setSummaryError("할 일이 없어 요약을 생성할 수 없습니다.");
      return;
    }

    setIsLoadingSummary(true);
    setSummaryError(null);
    setSummaryPeriod(period);

    try {
      // 기간에 따라 할 일 필터링
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfWeek = new Date(startOfDay);
      startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay()); // 이번 주 일요일

      let filteredTodos: Todo[] = [];
      if (period === "today") {
        // 오늘의 할 일: created_date가 오늘인 것들
        filteredTodos = todos.filter((todo) => {
          const createdDate = new Date(todo.created_date);
          return createdDate >= startOfDay;
        });
      } else {
        // 이번 주 할 일: created_date가 이번 주인 것들
        filteredTodos = todos.filter((todo) => {
          const createdDate = new Date(todo.created_date);
          return createdDate >= startOfWeek;
        });
      }

      if (filteredTodos.length === 0) {
        // 기존 요약 데이터 클리어
        setSummaryData(null);
        // 오류가 아닌 안내 메세지로 설정 
        setSummaryError(
          period === "today"
            ? "오늘 등록된 할 일이 없습니다."
            : "이번 주 등록된 할 일이 없습니다."
        );
        setIsLoadingSummary(false);
        return;
      }

      // API 호출
      const response = await fetch("/api/ai/summarize-todos", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          todos: filteredTodos,
          period,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "요약 생성에 실패했습니다.");
      }

      const data = await response.json();
      setSummaryData(data);
    } catch (error) {
      console.error("AI 요약 생성 오류:", error);
      setSummaryError(
        error instanceof Error
          ? error.message
          : "요약을 생성하는데 실패했습니다. 다시 시도해주세요."
      );
      setSummaryData(null);
    } finally {
      setIsLoadingSummary(false);
    }
  };

  /**
   * 사용자 정보 업데이트 함수
   */
  const updateUser = React.useCallback(
    (authUser: { id?: string; email?: string; user_metadata?: { name?: string } } | null) => {
      if (authUser) {
        setUser({
          id: authUser.id || "",
          email: authUser.email || "사용자",
          name:
            authUser.user_metadata?.name ||
            authUser.email?.split("@")[0] ||
            "사용자",
        });
        setIsLoadingUser(false);
      } else {
        setUser(null);
        setIsLoadingUser(false);
        router.push("/login");
      }
    },
    [router]
  );

  /**
   * 사용자 정보 로드 및 실시간 인증 상태 감지
   */
  React.useEffect(() => {
    // 초기 사용자 정보 로드
    const loadUser = async () => {
      try {
        const {
          data: { user: authUser },
          error,
        } = await supabase.auth.getUser();

        if (error) {
          console.error("사용자 정보 로드 오류:", error);
          updateUser(null);
          return;
        }

        updateUser(authUser);
      } catch (error) {
        console.error("사용자 정보 로드 오류:", error);
        updateUser(null);
      }
    };

    loadUser();

    // 실시간 인증 상태 변화 감지
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        // 로그인 성공 시 사용자 정보 업데이트
        updateUser(session.user);
      } else if (event === "SIGNED_OUT") {
        // 로그아웃 시 사용자 정보 제거 및 로그인 페이지로 이동
        setTodos([]);
        //updateUser(null);
        setUser(null);
        setIsLoadingUser(false);
        router.push("/login");
        router.refresh(); // 세션 정보 갱신
   
      } else if (event === "TOKEN_REFRESHED" && session?.user) {
        // 토큰 갱신 시 사용자 정보 업데이트
        updateUser(session.user);
      } else if (event === "USER_UPDATED" && session?.user) {
        // 사용자 정보 업데이트 시
        updateUser(session.user);
      }
    });

    // 컴포넌트 언마운트 시 구독 해제
    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, updateUser]);

  /**
   * 사용자 정보가 로드되면 할 일 목록 조회
   */
  React.useEffect(() => {
    if (user?.id) {
      fetchTodos();
    }
  }, [user?.id, fetchTodos]);

  /**
   * 로그아웃 핸들러
   */
  const handleLogout = async () => {
    setIsLoggingOut(true);

    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error("로그아웃 오류:", error);
        alert("로그아웃에 실패했습니다. 다시 시도해주세요.");
        setIsLoggingOut(false);
        return;
      }

      // 로그아웃 성공 시 onAuthStateChange에서 자동으로 처리됨
      // 세션 제거는 Supabase가 자동으로 처리하므로 여기서는 상태만 초기화
      //setUser(null);
      //router.push("/login");
      //router.refresh(); // 세션 정보 갱신
    } catch (error) {
      console.error("로그아웃 오류:", error);
      alert("예기치 못한 오류가 발생했습니다. 다시 시도해주세요.");
      setIsLoggingOut(false);
    }
  };

  // 사용자 정보 로딩 중에는 로딩 표시
  if (isLoadingUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <p className="text-muted-foreground">로딩 중...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* 헤더 */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-16 items-center justify-between px-4">
          {/* 로고 */}
          <Link href="/" className="flex items-center gap-2">
            <div className="flex items-center justify-center size-8 rounded-lg bg-primary text-primary-foreground">
              <CheckCircle2 className="size-5" />
            </div>
            <span className="text-xl font-bold">AI 할 일 관리</span>
          </Link>

          {/* 사용자 정보 및 로그아웃 */}
          {user && (
            <div className="flex items-center gap-4">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="flex items-center gap-2"
                    disabled={isLoggingOut}
                  >
                    <Avatar className="size-8">
                      <AvatarFallback>
                        {user.name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden sm:inline-block">{user.email}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium">{user.name}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="cursor-pointer"
                    disabled={isLoggingOut}
                  >
                    <LogOut className="mr-2 size-4" />
                    {isLoggingOut ? "로그아웃 중..." : "로그아웃"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      </header>

      {/* 메인 컨텐츠 */}
      <main className="container flex-1 px-4 py-6">
        <div className="flex flex-col gap-6 lg:flex-row">
          {/* 좌측: 할 일 추가 폼 */}
          <aside className="w-full lg:w-96 lg:shrink-0">
            <div className="sticky top-24">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  {editingTodo ? "할 일 수정" : "새 할 일 추가"}
                </h2>
                {editingTodo && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelForm}
                  >
                    취소
                  </Button>
                )}
              </div>
              <TodoForm
                initialData={editingTodo}
                onSubmit={editingTodo ? handleEditTodo : handleAddTodo}
                onCancel={editingTodo ? handleCancelForm : undefined}
                isLoading={isLoadingTodos}
              />
            </div>
          </aside>

          {/* 우측: 할 일 목록 */}
          <div className="flex-1 space-y-6">
            {/* 툴바 */}
            <div className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                {/* 검색 */}
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    placeholder="제목 또는 설명으로 검색..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {/* 필터 및 정렬 */}
              <div className="flex flex-wrap items-center gap-2">
                {/* 상태 필터 */}
                <div className="flex items-center gap-2">
                  <Filter className="size-4 text-muted-foreground" />
                  <Label htmlFor="status-filter" className="text-sm">
                    상태:
                  </Label>
                  <Select
                    value={statusFilter}
                    onValueChange={(value) => setStatusFilter(value as StatusFilter)}
                  >
                    <SelectTrigger id="status-filter" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">전체</SelectItem>
                      <SelectItem value="active">진행 중</SelectItem>
                      <SelectItem value="completed">완료</SelectItem>
                      <SelectItem value="overdue">지연</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* 우선순위 필터 */}
                <div className="flex items-center gap-2">
                  <Label htmlFor="priority-filter" className="text-sm">
                    우선순위:
                  </Label>
                  <Select
                    value={priorityFilter}
                    onValueChange={(value) => setPriorityFilter(value as Priority | "all")}
                  >
                    <SelectTrigger id="priority-filter" className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">전체</SelectItem>
                      <SelectItem value="high">높음</SelectItem>
                      <SelectItem value="medium">중간</SelectItem>
                      <SelectItem value="low">낮음</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* 정렬 */}
                <div className="flex items-center gap-2">
                  <ArrowUpDown className="size-4 text-muted-foreground" />
                  <Label htmlFor="sort" className="text-sm">
                    정렬:
                  </Label>
                  <Select
                    value={sortBy}
                    onValueChange={(value) => setSortBy(value as SortOption)}
                  >
                    <SelectTrigger id="sort" className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                    <SelectItem value="created_date">생성일순</SelectItem>
                    <SelectItem value="due_date">마감일순</SelectItem>
                    <SelectItem value="priority">우선순위순</SelectItem>
                    <SelectItem value="title">제목순</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Separator />
          </div>

          {/* AI 요약 섹션 */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="size-5 text-primary" />
                    AI 요약 및 분석
                  </CardTitle>
                  <CardDescription>
                    할 일 목록을 분석하여 요약과 인사이트를 제공합니다
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Tabs
                value={summaryPeriod}
                onValueChange={(value) => setSummaryPeriod(value as "today" | "week")}
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="today">오늘의 요약</TabsTrigger>
                  <TabsTrigger value="week">이번 주 요약</TabsTrigger>
                </TabsList>

                <TabsContent value="today" className="mt-4">
                  <div className="space-y-4">
                    <Button
                      onClick={() => handleGenerateSummary("today")}
                      disabled={isLoadingSummary || todos.length === 0}
                      className="w-full"
                    >
                      {isLoadingSummary && summaryPeriod === "today" ? (
                        <>
                          <Loader2 className="mr-2 size-4 animate-spin" />
                          분석 중...
                        </>
                      ) : (
                        <>
                          <Sparkles className="mr-2 size-4" />
                          오늘의 요약 생성
                        </>
                      )}
                    </Button>

                    {summaryError && summaryPeriod === "today" && (
                      <div className="rounded-md bg-muted/50 border border-muted p-4">
                        <div className="flex items-start gap-3">
                          <Calendar className="size-5 text-muted-foreground shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground mb-1">
                              {summaryError}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              할 일을 추가한 후 다시 시도해주세요.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {summaryData && summaryPeriod === "today" && (
                      <div className="space-y-4">
                        {/* 완료율 진행바 */}
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                              <Target className="size-4 text-primary" />
                              오늘의 완료율
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-2xl font-bold">
                                {extractCompletionRate(summaryData.summary)}%
                              </span>
                              <Badge variant="secondary" className="text-xs">
                                당일 집중도
                              </Badge>
                            </div>
                            <Progress value={extractCompletionRate(summaryData.summary)} className="h-3" />
                            <p className="text-sm text-muted-foreground">{summaryData.summary}</p>
                          </CardContent>
                        </Card>

                        {/* 남은 할 일 목록 */}
                        {getTodayRemainingTodos().length > 0 && (
                          <Card>
                            <CardHeader className="pb-3">
                              <CardTitle className="text-base flex items-center gap-2">
                                <Clock className="size-4 text-primary" />
                                남은 할 일 ({getTodayRemainingTodos().length}개)
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-2">
                                {getTodayRemainingTodos()
                                  .slice(0, 5)
                                  .map((todo) => (
                                    <div
                                      key={todo.id}
                                      className={cn(
                                        "flex items-center justify-between p-3 rounded-lg border",
                                        todo.priority === "high" && "border-destructive/50 bg-destructive/5",
                                        todo.priority === "medium" && "border-primary/30 bg-primary/5",
                                        todo.priority === "low" && "border-muted"
                                      )}
                                    >
                                      <span className="text-sm font-medium flex-1">{todo.title}</span>
                                      <Badge
                                        variant={
                                          todo.priority === "high"
                                            ? "destructive"
                                            : todo.priority === "medium"
                                              ? "default"
                                              : "secondary"
                                        }
                                        className="ml-2"
                                      >
                                        {todo.priority === "high"
                                          ? "높음"
                                          : todo.priority === "medium"
                                            ? "중간"
                                            : "낮음"}
                                      </Badge>
                                    </div>
                                  ))}
                              </div>
                            </CardContent>
                          </Card>
                        )}

                        {/* 긴급한 할 일 */}
                        {summaryData.urgentTasks.length > 0 && (
                          <Card className="border-destructive/50 bg-destructive/5">
                            <CardHeader className="pb-3">
                              <CardTitle className="text-base flex items-center gap-2 text-destructive">
                                <AlertCircle className="size-4" />
                                긴급한 할 일
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-2">
                                {summaryData.urgentTasks.map((task, index) => (
                                  <div
                                    key={index}
                                    className="flex items-center gap-2 p-2 rounded-md bg-background border border-destructive/20"
                                  >
                                    <AlertCircle className="size-4 text-destructive shrink-0" />
                                    <span className="text-sm font-medium">{task}</span>
                                  </div>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        )}

                        {/* 인사이트 */}
                        {summaryData.insights.length > 0 && (
                          <Card>
                            <CardHeader className="pb-3">
                              <CardTitle className="text-base flex items-center gap-2">
                                <Lightbulb className="size-4 text-primary" />
                                인사이트
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-3">
                                {summaryData.insights.map((insight, index) => (
                                  <div
                                    key={index}
                                    className="flex items-start gap-3 p-3 rounded-lg border bg-card"
                                  >
                                    <Lightbulb className="size-4 text-primary shrink-0 mt-0.5" />
                                    <p className="text-sm text-muted-foreground flex-1">{insight}</p>
                                  </div>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        )}

                        {/* 추천 사항 */}
                        {summaryData.recommendations.length > 0 && (
                          <Card className="border-primary/50 bg-primary/5">
                            <CardHeader className="pb-3">
                              <CardTitle className="text-base flex items-center gap-2 text-primary">
                                <Target className="size-4" />
                                추천 사항
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-3">
                                {summaryData.recommendations.map((rec, index) => (
                                  <div
                                    key={index}
                                    className="flex items-start gap-3 p-3 rounded-lg border border-primary/20 bg-background"
                                  >
                                    <CheckCircle2 className="size-4 text-primary shrink-0 mt-0.5" />
                                    <p className="text-sm text-foreground flex-1 font-medium">{rec}</p>
                                  </div>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        )}
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="week" className="mt-4">
                  <div className="space-y-4">
                    <Button
                      onClick={() => handleGenerateSummary("week")}
                      disabled={isLoadingSummary || todos.length === 0}
                      className="w-full"
                    >
                      {isLoadingSummary && summaryPeriod === "week" ? (
                        <>
                          <Loader2 className="mr-2 size-4 animate-spin" />
                          분석 중...
                        </>
                      ) : (
                        <>
                          <Sparkles className="mr-2 size-4" />
                          이번 주 요약 생성
                        </>
                      )}
                    </Button>

                    {summaryError && summaryPeriod === "week" && (
                      <div className="rounded-md bg-muted/50 border border-muted p-4">
                        <div className="flex items-start gap-3">
                          <Calendar className="size-5 text-muted-foreground shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground mb-1">
                              {summaryError}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              할 일을 추가한 후 다시 시도해주세요.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {summaryData && summaryPeriod === "week" && (
                      <div className="space-y-4">
                        {/* 주간 완료율 */}
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                              <BarChart3 className="size-4 text-primary" />
                              이번 주 완료율
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-2xl font-bold">
                                {extractCompletionRate(summaryData.summary)}%
                              </span>
                              <Badge variant="secondary" className="text-xs">
                                <TrendingUp className="size-3 mr-1" />
                                주간 패턴
                              </Badge>
                            </div>
                            <Progress value={extractCompletionRate(summaryData.summary)} className="h-3" />
                            <p className="text-sm text-muted-foreground">{summaryData.summary}</p>
                          </CardContent>
                        </Card>

                        {/* 긴급한 할 일 */}
                        {summaryData.urgentTasks.length > 0 && (
                          <Card className="border-destructive/50 bg-destructive/5">
                            <CardHeader className="pb-3">
                              <CardTitle className="text-base flex items-center gap-2 text-destructive">
                                <AlertCircle className="size-4" />
                                긴급한 할 일
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-2">
                                {summaryData.urgentTasks.map((task, index) => (
                                  <div
                                    key={index}
                                    className="flex items-center gap-2 p-2 rounded-md bg-background border border-destructive/20"
                                  >
                                    <AlertCircle className="size-4 text-destructive shrink-0" />
                                    <span className="text-sm font-medium">{task}</span>
                                  </div>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        )}

                        {/* 인사이트 */}
                        {summaryData.insights.length > 0 && (
                          <Card>
                            <CardHeader className="pb-3">
                              <CardTitle className="text-base flex items-center gap-2">
                                <Lightbulb className="size-4 text-primary" />
                                주간 패턴 분석
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-3">
                                {summaryData.insights.map((insight, index) => (
                                  <div
                                    key={index}
                                    className="flex items-start gap-3 p-3 rounded-lg border bg-card"
                                  >
                                    <Lightbulb className="size-4 text-primary shrink-0 mt-0.5" />
                                    <p className="text-sm text-muted-foreground flex-1">{insight}</p>
                                  </div>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        )}

                        {/* 추천 사항 및 다음 주 계획 */}
                        {summaryData.recommendations.length > 0 && (
                          <Card className="border-primary/50 bg-primary/5">
                            <CardHeader className="pb-3">
                              <CardTitle className="text-base flex items-center gap-2 text-primary">
                                <Target className="size-4" />
                                추천 사항 및 다음 주 계획
                              </CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="space-y-3">
                                {summaryData.recommendations.map((rec, index) => (
                                  <div
                                    key={index}
                                    className="flex items-start gap-3 p-3 rounded-lg border border-primary/20 bg-background"
                                  >
                                    <CheckCircle2 className="size-4 text-primary shrink-0 mt-0.5" />
                                    <p className="text-sm text-foreground flex-1 font-medium">{rec}</p>
                                  </div>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        )}
                      </div>
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* 삭제 확인 다이얼로그 */}
          <AlertDialog open={!!deleteTodoId} onOpenChange={(open) => !open && setDeleteTodoId(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>할 일 삭제</AlertDialogTitle>
                <AlertDialogDescription>
                  정말로 이 할 일을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>취소</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  삭제
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

            {/* 할 일 목록 */}
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  할 일 목록 ({filteredAndSortedTodos.length})
                </h2>
              </div>
              {/* 오류 메시지 */}
              {errorMessage && (
                <div className="mb-4 rounded-md bg-destructive/10 border border-destructive/20 p-3">
                  <p className="text-sm text-destructive">{errorMessage}</p>
                </div>
              )}
              <TodoList
                todos={filteredAndSortedTodos}
                isLoading={isLoadingTodos}
                onToggleComplete={handleToggleComplete}
                onEdit={handleStartEdit}
                onDelete={handleDeleteClick}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default HomePage;
