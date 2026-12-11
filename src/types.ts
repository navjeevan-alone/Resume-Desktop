export type TaskStatus = 'incomplete' | 'completed';
export type RecurrenceType = 'none' | 'daily' | 'weekdays' | 'weekly';

export type TaskPriority = 'normal' | 'high';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
  completed_at?: string | null;
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  created_at: string; // ISO 8601 UTC
  updated_at: string;
  last_worked_at: string | null;
  completed_at: string | null;
  recurrence?: RecurrenceType;
  last_recurred_date?: string | null; // YYYY-MM-DD
  priority?: TaskPriority; // 'high' or 'normal'
  sort_order?: number; // for custom drag-and-drop ranking
  subtasks?: Subtask[]; // stepwise milestone plan
}

export interface Checkpoint {
  id: string;
  task_id: string;
  completed_work: string;
  remaining_work: string;
  next_action: string;
  created_at: string; // ISO 8601 UTC
}

export type SessionStatus = 'active' | 'paused' | 'completed' | 'interrupted';

export interface WorkSession {
  id: string;
  task_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number; // accumulated active seconds (persisted)
  status: SessionStatus;
  last_resumed_at: string | null; // null if paused
  target_duration_seconds?: number | null; // optional pomodoro target (e.g. 1500 = 25m)
}

export interface AppSettings {
  start_at_signin: boolean;
  sound_enabled: boolean;
  compact_mode: boolean;
  last_heartbeat: string | null;
  last_active_task_id: string | null;
  default_pomodoro_minutes: number; // 0 for open-ended stopwatch, or 25, 50, etc.
  daily_goal_hours: number; // e.g. 4 for 4 hours/day, 0 if disabled
}

export interface InterruptedSessionInfo {
  session: WorkSession;
  task: Task;
  lastCheckpoint: Checkpoint | null;
  unrecordedSeconds: number;
  lastHeartbeatTime: string;
}

export interface ResumptionRecord {
  timestamp: string;
  secondsToResume: number;
}

export interface Milestone {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlockedAt: string | null;
}

export interface ProductivityStats {
  resumptionRecords: ResumptionRecord[];
  averageResumptionSeconds: number;
  fastestResumptionSeconds: number | null;
  cleanShutdownStreak: number;
  lastCleanShutdownDate: string | null;
  totalFocusedSeconds: number;
  unlockedMilestoneIds: string[];
}

export type AppView = 'welcome' | 'active' | 'task_list' | 'history' | 'stats' | 'settings';

