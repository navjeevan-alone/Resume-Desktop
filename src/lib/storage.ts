import { Task, Subtask, Checkpoint, WorkSession, AppSettings, InterruptedSessionInfo, ProductivityStats, ResumptionRecord, Milestone } from '../types.ts';
import { parse as parseYaml } from 'yaml';

const STORAGE_KEYS = {
  TASKS: 'resume_db_tasks',
  CHECKPOINTS: 'resume_db_checkpoints',
  SESSIONS: 'resume_db_sessions',
  SETTINGS: 'resume_db_settings',
  STATS: 'resume_db_stats',
};

// Default fallback settings
const DEFAULT_SETTINGS: AppSettings = {
  start_at_signin: true,
  sound_enabled: true,
  compact_mode: false,
  last_heartbeat: null,
  last_active_task_id: null,
  default_pomodoro_minutes: 0,
  daily_goal_hours: 4, // Default 4 hours daily focused goal
};

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'id_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
}

// Low-level safe storage access
function readJSON<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`[Storage] Failed to read key: ${key}`, err);
    return defaultValue;
  }
}

function writeJSON<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`[Storage] Failed to write key: ${key}`, err);
  }
}

// ==========================================
// TASKS REPOSITORY
// ==========================================

export function getTasks(): Task[] {
  initializeDatabaseIfEmpty();
  const tasks = readJSON<Task[]>(STORAGE_KEYS.TASKS, []);
  return processRecurringTasks(tasks);
}

/**
 * Checks for completed recurring tasks whose cadence (daily, weekdays, weekly)
 * has rolled over into a new period, and resets them to incomplete with their
 * previous next action ready.
 */
function processRecurringTasks(tasks: Task[]): Task[] {
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const dayOfWeek = today.getDay(); // 0 is Sunday, 6 is Saturday
  let hasChanges = false;

  const updatedTasks = tasks.map(task => {
    if (!task.recurrence || task.recurrence === 'none') {
      return task;
    }

    // Only recur completed tasks when the interval elapses
    if (task.status === 'completed' && task.completed_at) {
      const completedDate = task.completed_at.slice(0, 10);
      let shouldRecur = false;

      if (task.recurrence === 'daily') {
        shouldRecur = completedDate !== todayStr;
      } else if (task.recurrence === 'weekdays') {
        const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
        shouldRecur = isWeekday && completedDate !== todayStr;
      } else if (task.recurrence === 'weekly') {
        const compTime = new Date(task.completed_at).getTime();
        const diffDays = (today.getTime() - compTime) / (1000 * 60 * 60 * 24);
        shouldRecur = diffDays >= 7;
      }

      if (shouldRecur) {
        hasChanges = true;
        return {
          ...task,
          status: 'incomplete' as const,
          completed_at: null,
          last_recurred_date: todayStr,
          updated_at: new Date().toISOString(),
        };
      }
    }

    return task;
  });

  if (hasChanges) {
    writeJSON(STORAGE_KEYS.TASKS, updatedTasks);
  }

  return updatedTasks;
}

export function getTask(id: string): Task | null {
  const tasks = getTasks();
  return tasks.find(t => t.id === id) || null;
}

export function createTask(
  title: string, 
  recurrence: 'none' | 'daily' | 'weekdays' | 'weekly' = 'none',
  priority: 'normal' | 'high' = 'normal',
  subtasksList?: (string | { title: string; completed?: boolean })[]
): Task {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) {
    throw new Error('Task title cannot be empty.');
  }

  const now = new Date().toISOString();
  const tasks = getTasks();
  const minOrder = tasks.reduce((min, t) => Math.min(min, t.sort_order ?? 0), 0);

  const formattedSubtasks: Subtask[] = (subtasksList || []).map(s => {
    if (typeof s === 'string') {
      return {
        id: generateId(),
        title: s.trim(),
        completed: false,
      };
    }
    return {
      id: generateId(),
      title: s.title.trim(),
      completed: Boolean(s.completed),
      completed_at: s.completed ? now : null,
    };
  }).filter(s => s.title.length > 0);

  const newTask: Task = {
    id: generateId(),
    title: trimmedTitle,
    status: 'incomplete',
    created_at: now,
    updated_at: now,
    last_worked_at: null,
    completed_at: null,
    recurrence,
    last_recurred_date: recurrence !== 'none' ? now.slice(0, 10) : null,
    priority,
    sort_order: minOrder - 1,
    subtasks: formattedSubtasks,
  };

  tasks.unshift(newTask);
  writeJSON(STORAGE_KEYS.TASKS, tasks);
  return newTask;
}

// ==========================================
// SUBTASKS / MILESTONE STEPWISE PLAN
// ==========================================

export function addSubtask(taskId: string, subtaskTitle: string): Subtask {
  const trimmed = subtaskTitle.trim();
  if (!trimmed) {
    throw new Error('Subtask title cannot be empty.');
  }
  const task = getTask(taskId);
  if (!task) {
    throw new Error(`Task ${taskId} not found.`);
  }

  const newSubtask: Subtask = {
    id: generateId(),
    title: trimmed,
    completed: false,
  };

  const currentSubtasks = task.subtasks || [];
  const updatedSubtasks = [...currentSubtasks, newSubtask];
  updateTask(taskId, { subtasks: updatedSubtasks });
  return newSubtask;
}

export function toggleSubtask(taskId: string, subtaskId: string): Task {
  const task = getTask(taskId);
  if (!task) {
    throw new Error(`Task ${taskId} not found.`);
  }

  const now = new Date().toISOString();
  const subtasks = (task.subtasks || []).map(st => {
    if (st.id === subtaskId) {
      const nextCompleted = !st.completed;
      return {
        ...st,
        completed: nextCompleted,
        completed_at: nextCompleted ? now : null,
      };
    }
    return st;
  });

  return updateTask(taskId, { subtasks });
}

export function updateSubtaskTitle(taskId: string, subtaskId: string, newTitle: string): Task {
  const trimmed = newTitle.trim();
  if (!trimmed) {
    throw new Error('Subtask title cannot be empty.');
  }
  const task = getTask(taskId);
  if (!task) {
    throw new Error(`Task ${taskId} not found.`);
  }

  const subtasks = (task.subtasks || []).map(st => {
    if (st.id === subtaskId) {
      return {
        ...st,
        title: trimmed,
      };
    }
    return st;
  });

  return updateTask(taskId, { subtasks });
}

export function deleteSubtask(taskId: string, subtaskId: string): Task {
  const task = getTask(taskId);
  if (!task) {
    throw new Error(`Task ${taskId} not found.`);
  }

  const subtasks = (task.subtasks || []).filter(st => st.id !== subtaskId);
  return updateTask(taskId, { subtasks });
}

export function reorderSubtasks(taskId: string, orderedSubtaskIds: string[]): Task {
  const task = getTask(taskId);
  if (!task) {
    throw new Error(`Task ${taskId} not found.`);
  }

  const current = task.subtasks || [];
  const map = new Map(current.map(st => [st.id, st]));
  const reordered: Subtask[] = [];
  for (const id of orderedSubtaskIds) {
    const st = map.get(id);
    if (st) reordered.push(st);
  }
  for (const st of current) {
    if (!reordered.some(r => r.id === st.id)) {
      reordered.push(st);
    }
  }

  return updateTask(taskId, { subtasks: reordered });
}

/**
 * Persists user-defined drag-and-drop order for incomplete tasks
 */
export function reorderTasks(orderedTaskIds: string[]): void {
  const tasks = getTasks();
  const idToOrder = new Map<string, number>();
  orderedTaskIds.forEach((id, index) => {
    idToOrder.set(id, index);
  });

  const updatedTasks = tasks.map(t => {
    if (idToOrder.has(t.id)) {
      return {
        ...t,
        sort_order: idToOrder.get(t.id)!,
        updated_at: new Date().toISOString(),
      };
    }
    return t;
  });

  writeJSON(STORAGE_KEYS.TASKS, updatedTasks);
}

export function updateTask(id: string, updates: Partial<Task>): Task {
  const tasks = getTasks();
  const index = tasks.findIndex(t => t.id === id);
  if (index === -1) {
    throw new Error(`Task with id ${id} not found.`);
  }

  if (updates.title !== undefined && !updates.title.trim()) {
    throw new Error('Task title cannot be empty or whitespace.');
  }

  const updated: Task = {
    ...tasks[index],
    ...updates,
    updated_at: new Date().toISOString(),
  };

  tasks[index] = updated;
  writeJSON(STORAGE_KEYS.TASKS, tasks);
  return updated;
}

export function completeTask(id: string): Task {
  // If an active session exists for this task, finish it first
  const activeSession = getActiveSession();
  if (activeSession && activeSession.task_id === id) {
    finishSession(activeSession.id);
  }

  const now = new Date().toISOString();
  return updateTask(id, {
    status: 'completed',
    completed_at: now,
  });
}

export function reopenTask(id: string): Task {
  return updateTask(id, {
    status: 'incomplete',
    completed_at: null,
  });
}

export function deleteTask(id: string): void {
  const tasks = getTasks().filter(t => t.id !== id);
  writeJSON(STORAGE_KEYS.TASKS, tasks);

  // Clean up associated checkpoints and sessions
  const checkpoints = getCheckpoints().filter(c => c.task_id !== id);
  writeJSON(STORAGE_KEYS.CHECKPOINTS, checkpoints);

  const sessions = getSessions().filter(s => s.task_id !== id);
  writeJSON(STORAGE_KEYS.SESSIONS, sessions);
}

/**
 * Returns the most recently active incomplete task
 */
export function getLatestIncompleteTask(): Task | null {
  const tasks = getTasks().filter(t => t.status === 'incomplete');
  if (tasks.length === 0) return null;

  // Prioritize custom order, then high priority, then last_worked_at
  return tasks.sort((a, b) => {
    if (a.sort_order !== undefined && b.sort_order !== undefined) {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    } else if (a.sort_order !== undefined) {
      return -1;
    } else if (b.sort_order !== undefined) {
      return 1;
    }

    if (a.priority === 'high' && b.priority !== 'high') return -1;
    if (b.priority === 'high' && a.priority !== 'high') return 1;

    const timeA = a.last_worked_at ? new Date(a.last_worked_at).getTime() : new Date(a.created_at).getTime();
    const timeB = b.last_worked_at ? new Date(b.last_worked_at).getTime() : new Date(b.created_at).getTime();
    return timeB - timeA;
  })[0];
}

// ==========================================
// CHECKPOINTS REPOSITORY
// ==========================================

export function getCheckpoints(taskId?: string): Checkpoint[] {
  const all = readJSON<Checkpoint[]>(STORAGE_KEYS.CHECKPOINTS, []);
  if (!taskId) return all;
  return all
    .filter(c => c.task_id === taskId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getLatestCheckpoint(taskId: string): Checkpoint | null {
  const forTask = getCheckpoints(taskId);
  return forTask.length > 0 ? forTask[0] : null;
}

export function createCheckpoint(
  taskId: string,
  completedWork: string,
  remainingWork: string,
  nextAction: string
): Checkpoint {
  const task = getTask(taskId);
  if (!task) {
    throw new Error(`Cannot create checkpoint for non-existent task ${taskId}`);
  }

  const now = new Date().toISOString();
  const checkpoint: Checkpoint = {
    id: generateId(),
    task_id: taskId,
    completed_work: completedWork.trim(),
    remaining_work: remainingWork.trim(),
    next_action: nextAction.trim(),
    created_at: now,
  };

  const all = getCheckpoints();
  all.unshift(checkpoint);
  writeJSON(STORAGE_KEYS.CHECKPOINTS, all);

  // Also update task's updated_at
  updateTask(taskId, {});

  return checkpoint;
}

// ==========================================
// SESSIONS & TIMER REPOSITORY
// ==========================================

export function getSessions(): WorkSession[] {
  return readJSON<WorkSession[]>(STORAGE_KEYS.SESSIONS, []);
}

export function getActiveSession(): WorkSession | null {
  const sessions = getSessions();
  return sessions.find(s => s.status === 'active' || s.status === 'paused') || null;
}

export function startSession(taskId: string, targetDurationSeconds?: number | null): WorkSession {
  const task = getTask(taskId);
  if (!task) {
    throw new Error(`Cannot start session for non-existent task ${taskId}`);
  }
  if (task.status === 'completed') {
    throw new Error('Cannot start a session on a completed task.');
  }

  // Enforce invariant: only one active work session at a time
  const currentActive = getActiveSession();
  if (currentActive) {
    if (currentActive.task_id === taskId && currentActive.status === 'active') {
      if (targetDurationSeconds !== undefined) {
        currentActive.target_duration_seconds = targetDurationSeconds;
        const all = getSessions();
        const idx = all.findIndex(s => s.id === currentActive.id);
        if (idx !== -1) {
          all[idx] = currentActive;
          writeJSON(STORAGE_KEYS.SESSIONS, all);
        }
      }
      return currentActive;
    }
    // Automatically preserve and pause the previous session
    pauseSession(currentActive.id);
  }

  // If there's an existing paused session for this exact task, resume it instead of creating a fragmented session
  // or create a new session if preferred.
  // Requirement: "Each task should support multiple work sessions (not necessarily completed in one sitting). Preserve previous sessions when a task is resumed."
  const existingPausedForTask = getSessions().find(s => s.task_id === taskId && s.status === 'paused');
  if (existingPausedForTask) {
    if (targetDurationSeconds !== undefined) {
      existingPausedForTask.target_duration_seconds = targetDurationSeconds;
    }
    return resumeSession(existingPausedForTask.id);
  }

  const now = new Date().toISOString();
  const settings = getSettings();
  const targetSec = targetDurationSeconds !== undefined
    ? targetDurationSeconds
    : (settings.default_pomodoro_minutes > 0 ? settings.default_pomodoro_minutes * 60 : null);

  const newSession: WorkSession = {
    id: generateId(),
    task_id: taskId,
    started_at: now,
    ended_at: null,
    duration_seconds: 0,
    status: 'active',
    last_resumed_at: now,
    target_duration_seconds: targetSec,
  };

  const sessions = getSessions();
  sessions.unshift(newSession);
  writeJSON(STORAGE_KEYS.SESSIONS, sessions);

  // Update task's last_worked_at
  updateTask(taskId, { last_worked_at: now });

  // Update settings heartbeat
  settings.last_heartbeat = now;
  settings.last_active_task_id = taskId;
  saveSettings(settings);

  return newSession;
}

export function pauseSession(sessionId: string): WorkSession {
  const sessions = getSessions();
  const session = sessions.find(s => s.id === sessionId);
  if (!session) {
    throw new Error(`Session ${sessionId} not found`);
  }

  if (session.status !== 'active') {
    return session;
  }

  const now = new Date();
  let additionalSeconds = 0;
  if (session.last_resumed_at) {
    const elapsed = Math.floor((now.getTime() - new Date(session.last_resumed_at).getTime()) / 1000);
    if (elapsed > 0) {
      additionalSeconds = elapsed;
    }
  }

  session.duration_seconds += additionalSeconds;
  session.status = 'paused';
  session.last_resumed_at = null;

  writeJSON(STORAGE_KEYS.SESSIONS, sessions);

  // Update heartbeat
  const settings = getSettings();
  settings.last_heartbeat = now.toISOString();
  saveSettings(settings);

  return session;
}

export function resumeSession(sessionId: string): WorkSession {
  const sessions = getSessions();
  const session = sessions.find(s => s.id === sessionId);
  if (!session) {
    throw new Error(`Session ${sessionId} not found`);
  }

  // Ensure no other session is active
  const otherActive = sessions.find(s => s.id !== sessionId && s.status === 'active');
  if (otherActive) {
    pauseSession(otherActive.id);
  }

  const now = new Date().toISOString();
  session.status = 'active';
  session.last_resumed_at = now;

  writeJSON(STORAGE_KEYS.SESSIONS, sessions);

  // Update task's last_worked_at
  updateTask(session.task_id, { last_worked_at: now });

  // Update heartbeat
  const settings = getSettings();
  settings.last_heartbeat = now;
  settings.last_active_task_id = session.task_id;
  saveSettings(settings);

  return session;
}

export function updateSessionTargetDuration(sessionId: string, targetDurationSeconds: number | null): void {
  const sessions = getSessions();
  const session = sessions.find(s => s.id === sessionId);
  if (session) {
    session.target_duration_seconds = targetDurationSeconds;
    writeJSON(STORAGE_KEYS.SESSIONS, sessions);
  }
}

export function finishSession(sessionId: string): WorkSession {
  let sessions = getSessions();
  const session = sessions.find(s => s.id === sessionId);
  if (!session) {
    throw new Error(`Session ${sessionId} not found`);
  }

  const now = new Date();
  if (session.status === 'active' && session.last_resumed_at) {
    const elapsed = Math.floor((now.getTime() - new Date(session.last_resumed_at).getTime()) / 1000);
    if (elapsed > 0) {
      session.duration_seconds += elapsed;
    }
  }

  session.status = 'completed';
  session.ended_at = now.toISOString();
  session.last_resumed_at = null;

  // Logging rule: Ignore sessions shorter than 1 minute (60s), as they may be accidental clicks
  if (session.duration_seconds < 60) {
    sessions = sessions.filter(s => s.id !== sessionId);
  }

  writeJSON(STORAGE_KEYS.SESSIONS, sessions);

  // Reset active session in settings
  const settings = getSettings();
  settings.last_heartbeat = null;
  saveSettings(settings);

  return session;
}

/**
 * Returns all valid sessions for a given task (ignoring accidental sessions < 60s if completed)
 */
export function getTaskSessions(taskId: string): WorkSession[] {
  return getSessions()
    .filter(s => s.task_id === taskId && (s.status === 'active' || s.status === 'paused' || s.duration_seconds >= 60))
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
}

/**
 * Periodically updates the active session accumulated seconds in storage
 * for crash resilience and sleep detection.
 */
export function recordSessionHeartbeat(sessionId: string, currentTotalSeconds: number): void {
  const sessions = getSessions();
  const session = sessions.find(s => s.id === sessionId);
  if (session && session.status === 'active') {
    session.duration_seconds = currentTotalSeconds;
    session.last_resumed_at = new Date().toISOString();
    writeJSON(STORAGE_KEYS.SESSIONS, sessions);

    const settings = getSettings();
    settings.last_heartbeat = new Date().toISOString();
    saveSettings(settings);
  }
}

/**
 * Checks if the last session was abruptly interrupted (e.g., PC sleep, power outage, browser close)
 */
export function checkForInterruptedSession(): InterruptedSessionInfo | null {
  const sessions = getSessions();
  const activeSession = sessions.find(s => s.status === 'active');
  if (!activeSession) return null;

  const settings = getSettings();
  const lastHeartbeat = settings.last_heartbeat || activeSession.last_resumed_at || activeSession.started_at;
  const lastHeartbeatTime = new Date(lastHeartbeat).getTime();
  const now = Date.now();
  const gapSeconds = Math.floor((now - lastHeartbeatTime) / 1000);

  // If more than 90 seconds elapsed since the last heartbeat, the session was interrupted by sleep/crash
  if (gapSeconds > 90) {
    const task = getTask(activeSession.task_id);
    if (!task) return null;
    const lastCheckpoint = getLatestCheckpoint(task.id);

    return {
      session: activeSession,
      task,
      lastCheckpoint,
      unrecordedSeconds: gapSeconds,
      lastHeartbeatTime: new Date(lastHeartbeat).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }

  return null;
}

export function resolveInterruptedSession(
  sessionId: string,
  decision: 'conservative' | 'include_all' | 'discard_interval'
): WorkSession {
  const sessions = getSessions();
  const session = sessions.find(s => s.id === sessionId);
  if (!session) {
    throw new Error('Session not found');
  }

  const settings = getSettings();
  const now = new Date();

  if (decision === 'conservative' || decision === 'discard_interval') {
    // Keep declared time only up to last known heartbeat; do NOT add uncertain sleep/off time
    session.status = 'paused';
    session.last_resumed_at = null;
  } else if (decision === 'include_all') {
    // User verified they were working the whole interval
    const lastHeartbeat = settings.last_heartbeat ? new Date(settings.last_heartbeat).getTime() : now.getTime();
    const gap = Math.floor((now.getTime() - lastHeartbeat) / 1000);
    if (gap > 0) {
      session.duration_seconds += gap;
    }
    session.status = 'paused';
    session.last_resumed_at = null;
  }

  writeJSON(STORAGE_KEYS.SESSIONS, sessions);
  settings.last_heartbeat = now.toISOString();
  saveSettings(settings);

  return session;
}

export function getTotalSessionTimeForTask(taskId: string): number {
  const sessions = getSessions().filter(s => s.task_id === taskId);
  return sessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0);
}

/**
 * Calculates total focus seconds logged today (YYYY-MM-DD) across all tasks
 */
export function getTodayFocusedSeconds(): number {
  const todayStr = new Date().toISOString().slice(0, 10);
  const sessions = getSessions();
  return sessions
    .filter(s => s.started_at && s.started_at.slice(0, 10) === todayStr)
    .reduce((sum, s) => sum + (s.duration_seconds || 0), 0);
}

// ==========================================
// SETTINGS REPOSITORY
// ==========================================

export function getSettings(): AppSettings {
  return readJSON<AppSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
}

export function saveSettings(settings: AppSettings): void {
  writeJSON(STORAGE_KEYS.SETTINGS, settings);
}

// ==========================================
// INITIAL DATABASE SEED
// ==========================================

function initializeDatabaseIfEmpty(): void {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.TASKS);
    if (existing !== null) return;

    // Seed initial introductory task matching the prompt's realistic example
    const taskId = generateId();
    const now = new Date();
    const pastTime = new Date(now.getTime() - 45 * 60 * 1000).toISOString();

    const initialTask: Task = {
      id: taskId,
      title: 'Build AI learning app',
      status: 'incomplete',
      created_at: pastTime,
      updated_at: pastTime,
      last_worked_at: pastTime,
      completed_at: null,
    };

    const initialCheckpoint: Checkpoint = {
      id: generateId(),
      task_id: taskId,
      completed_work: 'Implemented the signup form UI and basic layout structure.',
      remaining_work: 'Input validation, error message tooltips, and state persistence.',
      next_action: 'Complete input validation on email and password fields.',
      created_at: pastTime,
    };

    const initialSession: WorkSession = {
      id: generateId(),
      task_id: taskId,
      started_at: pastTime,
      ended_at: pastTime,
      duration_seconds: 1458, // 24m 18s
      status: 'completed',
      last_resumed_at: null,
    };

    writeJSON(STORAGE_KEYS.TASKS, [initialTask]);
    writeJSON(STORAGE_KEYS.CHECKPOINTS, [initialCheckpoint]);
    writeJSON(STORAGE_KEYS.SESSIONS, [initialSession]);
    writeJSON(STORAGE_KEYS.SETTINGS, {
      ...DEFAULT_SETTINGS,
      last_active_task_id: taskId,
    });
  } catch (e) {
    console.error('Failed to initialize local database:', e);
  }
}

// ==========================================
// EXPORT / IMPORT / BACKUP
// ==========================================

export function exportDatabaseBackup(): string {
  const backup = {
    version: 1,
    exported_at: new Date().toISOString(),
    tasks: getTasks(),
    checkpoints: getCheckpoints(),
    sessions: getSessions(),
    settings: getSettings(),
    stats: getProductivityStats(),
  };
  return JSON.stringify(backup, null, 2);
}

export function importDatabaseBackup(jsonContent: string): boolean {
  try {
    const data = JSON.parse(jsonContent);
    if (!data.tasks || !Array.isArray(data.tasks)) {
      throw new Error('Invalid backup file format: missing tasks array');
    }
    writeJSON(STORAGE_KEYS.TASKS, data.tasks);
    writeJSON(STORAGE_KEYS.CHECKPOINTS, data.checkpoints || []);
    writeJSON(STORAGE_KEYS.SESSIONS, data.sessions || []);
    if (data.settings) {
      writeJSON(STORAGE_KEYS.SETTINGS, data.settings);
    }
    if (data.stats) {
      writeJSON(STORAGE_KEYS.STATS, data.stats);
    }
    return true;
  } catch (err) {
    console.error('Backup import error:', err);
    throw err;
  }
}

/**
 * Exports all completed sessions and accumulated time as a clean CSV string
 */
export function exportSessionsToCSV(): string {
  const tasks = getTasks();
  const sessions = getSessions();
  const taskMap = new Map(tasks.map(t => [t.id, t.title]));

  const headers = ['Session ID', 'Task Title', 'Started At', 'Ended At', 'Duration Seconds', 'Duration Minutes', 'Status'];
  const rows = sessions.map(s => [
    `"${s.id}"`,
    `"${(taskMap.get(s.task_id) || 'Unknown Task').replace(/"/g, '""')}"`,
    `"${s.started_at}"`,
    `"${s.ended_at || ''}"`,
    s.duration_seconds,
    (s.duration_seconds / 60).toFixed(1),
    `"${s.status}"`
  ]);

  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

// ==========================================
// YAML / JSON BULK TASK & MILESTONE IMPORT
// ==========================================

export const YAML_EXAMPLE_TEMPLATE = `# Resume — Strict Tasks & Milestone Plan Format
tasks:
  - title: "Build Payment & Subscription System"
    priority: "high"            # high | normal (default: normal)
    recurrence: "none"          # none | daily | weekdays | weekly (default: none)
    next_action: "Configure webhook signature validation"
    subtasks:
      - "Configure webhook signature validation"
      - "Implement idempotent invoice handler"
      - "Build subscription upgrade & downgrade modal"
      - "Add automated transaction receipt dispatch"

  - title: "Daily Architecture Review"
    priority: "normal"
    recurrence: "weekdays"
    next_action: "Review open pull requests"
    subtasks:
      - "Review open pull requests"
      - "Inspect CI build latency and flaky tests"

  - title: "Windows Packaging & Distribution"
    priority: "high"
    next_action: "Setup WiX MSI bundle installer"
    subtasks:
      - "Setup WiX MSI bundle installer"
      - "Test auto-start registry hook on clean reboot"
      - "Audit offline database migration scripts"
`;

export interface YamlImportResult {
  success: boolean;
  importedCount: number;
  tasks: Task[];
  errors: string[];
}

export function importTasksFromYAML(yamlContent: string): YamlImportResult {
  const errors: string[] = [];
  if (!yamlContent || !yamlContent.trim()) {
    return {
      success: false,
      importedCount: 0,
      tasks: [],
      errors: ['Input is empty. Please provide tasks in YAML or JSON format.'],
    };
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(yamlContent);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      importedCount: 0,
      tasks: [],
      errors: [`Syntax error: ${msg}`],
    };
  }

  // Handle both { tasks: [...] } object or root array [...]
  let rawTasks: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawTasks = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).tasks)) {
    rawTasks = (parsed as Record<string, unknown>).tasks as unknown[];
  } else {
    return {
      success: false,
      importedCount: 0,
      tasks: [],
      errors: ['Invalid structure: Expected a "tasks:" key containing a list of tasks, or a root array.'],
    };
  }

  if (rawTasks.length === 0) {
    return {
      success: false,
      importedCount: 0,
      tasks: [],
      errors: ['No tasks found in the provided YAML/JSON.'],
    };
  }

  const createdTasks: Task[] = [];
  rawTasks.forEach((item, index) => {
    const taskNum = index + 1;
    if (!item || typeof item !== 'object') {
      errors.push(`Task #${taskNum} must be an object with at least a 'title' field.`);
      return;
    }

    const itemObj = item as Record<string, unknown>;
    const title = typeof itemObj.title === 'string' ? itemObj.title.trim() : '';
    if (!title) {
      errors.push(`Task #${taskNum} is missing a required 'title' string.`);
      return;
    }

    let recurrence: 'none' | 'daily' | 'weekdays' | 'weekly' = 'none';
    if (typeof itemObj.recurrence === 'string' && ['none', 'daily', 'weekdays', 'weekly'].includes(itemObj.recurrence)) {
      recurrence = itemObj.recurrence as 'none' | 'daily' | 'weekdays' | 'weekly';
    }

    let priority: 'normal' | 'high' = 'normal';
    if (itemObj.priority === 'high' || itemObj.priority === 'normal') {
      priority = itemObj.priority as 'normal' | 'high';
    }

    // Subtasks / stepwise milestones
    const subtasksList: (string | { title: string; completed?: boolean })[] = [];
    if (Array.isArray(itemObj.subtasks)) {
      itemObj.subtasks.forEach((st: unknown) => {
        if (typeof st === 'string' && st.trim()) {
          subtasksList.push(st.trim());
        } else if (st && typeof st === 'object') {
          const stObj = st as Record<string, unknown>;
          if (typeof stObj.title === 'string' && stObj.title.trim()) {
            subtasksList.push({
              title: stObj.title.trim(),
              completed: Boolean(stObj.completed),
            });
          }
        }
      });
    }

    try {
      const task = createTask(title, recurrence, priority, subtasksList);

      // If next_action is provided, create initial checkpoint
      const nextAction = typeof itemObj.next_action === 'string' ? itemObj.next_action.trim() : '';
      if (nextAction) {
        createCheckpoint(task.id, '', '', nextAction);
      } else if (subtasksList.length > 0) {
        // Automatically default next_action to the first incomplete subtask
        const firstStep = subtasksList[0];
        const firstStepTitle = typeof firstStep === 'string' ? firstStep : firstStep.title;
        if (firstStepTitle) {
          createCheckpoint(task.id, '', '', firstStepTitle);
        }
      }

      createdTasks.push(task);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`Task #${taskNum} ("${title}"): ${msg}`);
    }
  });

  return {
    success: createdTasks.length > 0 && errors.length === 0,
    importedCount: createdTasks.length,
    tasks: createdTasks,
    errors,
  };
}

// ==========================================
// PRODUCTIVITY & RESTRAINED GAMIFICATION
// ==========================================

export const MILESTONES_DEFINITIONS: Milestone[] = [
  {
    id: 'first_session',
    title: 'First Initiation',
    description: 'Completed your first focused work session.',
    icon: 'PlayCircle',
    unlockedAt: null,
  },
  {
    id: 'fast_starter',
    title: 'Instant Re-entry',
    description: 'Resumed work in under 30 seconds from opening.',
    icon: 'Zap',
    unlockedAt: null,
  },
  {
    id: 'deep_diver',
    title: 'Deep Diver',
    description: 'Maintained continuous focus in a single session for over 25 minutes.',
    icon: 'Target',
    unlockedAt: null,
  },
  {
    id: 'clean_closer',
    title: 'Loop Closer',
    description: 'Saved your next action before shutting down.',
    icon: 'CheckCircle2',
    unlockedAt: null,
  },
  {
    id: 'streak_3',
    title: 'Consistent Intent',
    description: 'Achieved a 3-day clean shutdown streak.',
    icon: 'Flame',
    unlockedAt: null,
  },
  {
    id: 'ten_hours',
    title: 'Ten Hours of Focus',
    description: 'Accumulated 10 hours of declared, intentional work.',
    icon: 'Clock',
    unlockedAt: null,
  },
];

const DEFAULT_STATS: ProductivityStats = {
  resumptionRecords: [],
  averageResumptionSeconds: 0,
  fastestResumptionSeconds: null,
  cleanShutdownStreak: 0,
  lastCleanShutdownDate: null,
  totalFocusedSeconds: 0,
  unlockedMilestoneIds: [],
};

export function getProductivityStats(): ProductivityStats {
  const stats = readJSON<ProductivityStats>(STORAGE_KEYS.STATS, DEFAULT_STATS);
  // Dynamically compute total focused time from sessions
  const sessions = getSessions();
  const totalSeconds = sessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0);
  stats.totalFocusedSeconds = totalSeconds;

  // Check and unlock milestones dynamically
  const unlocked = new Set<string>(stats.unlockedMilestoneIds || []);
  if (sessions.some(s => s.duration_seconds >= 60)) {
    unlocked.add('first_session');
  }
  if (sessions.some(s => s.duration_seconds >= 1500)) { // 25 mins
    unlocked.add('deep_diver');
  }
  if (stats.fastestResumptionSeconds !== null && stats.fastestResumptionSeconds <= 30) {
    unlocked.add('fast_starter');
  }
  if (stats.cleanShutdownStreak >= 1) {
    unlocked.add('clean_closer');
  }
  if (stats.cleanShutdownStreak >= 3) {
    unlocked.add('streak_3');
  }
  if (totalSeconds >= 36000) { // 10 hours
    unlocked.add('ten_hours');
  }

  stats.unlockedMilestoneIds = Array.from(unlocked);
  return stats;
}

export function saveProductivityStats(stats: ProductivityStats): void {
  writeJSON(STORAGE_KEYS.STATS, stats);
}

/**
 * Records resumption velocity: how many seconds elapsed from app startup
 * until the user clicked [Resume Task] or started a task.
 */
export function recordResumptionVelocity(seconds: number): void {
  if (seconds < 0) return;
  const stats = getProductivityStats();
  const record: ResumptionRecord = {
    timestamp: new Date().toISOString(),
    secondsToResume: Math.round(seconds),
  };

  stats.resumptionRecords.unshift(record);
  // Keep last 30 records
  if (stats.resumptionRecords.length > 30) {
    stats.resumptionRecords = stats.resumptionRecords.slice(0, 30);
  }

  // Recalculate average
  const total = stats.resumptionRecords.reduce((sum, r) => sum + r.secondsToResume, 0);
  stats.averageResumptionSeconds = Math.round(total / stats.resumptionRecords.length);

  // Update fastest
  if (stats.fastestResumptionSeconds === null || seconds < stats.fastestResumptionSeconds) {
    stats.fastestResumptionSeconds = Math.round(seconds);
  }

  saveProductivityStats(stats);
}

/**
 * Records that the user declared a clean checkpoint / wrap-up prior to closing.
 * Keeps streak robust against weekend/rest days (does not penalize missing days).
 */
export function recordCleanShutdown(): void {
  const stats = getProductivityStats();
  const today = new Date().toISOString().slice(0, 10);

  if (stats.lastCleanShutdownDate === today) {
    // Already recorded for today
    return;
  }

  if (!stats.lastCleanShutdownDate) {
    stats.cleanShutdownStreak = 1;
  } else {
    const lastDate = new Date(stats.lastCleanShutdownDate);
    const currentDate = new Date(today);
    const diffDays = Math.round((currentDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));

    // If within 1 to 3 days (accommodates weekends cleanly without punishment)
    if (diffDays >= 1 && diffDays <= 3) {
      stats.cleanShutdownStreak += 1;
    } else {
      stats.cleanShutdownStreak = 1;
    }
  }

  stats.lastCleanShutdownDate = today;
  saveProductivityStats(stats);
}

/**
 * Returns focus time grouped by date YYYY-MM-DD for the last 84 days (12 weeks)
 */
export function getHeatmapData(): Record<string, number> {
  const sessions = getSessions();
  const map: Record<string, number> = {};

  for (const s of sessions) {
    if (!s.started_at) continue;
    const dateKey = s.started_at.slice(0, 10);
    map[dateKey] = (map[dateKey] || 0) + (s.duration_seconds || 0);
  }

  return map;
}

export function clearDatabase(): void {
  localStorage.removeItem(STORAGE_KEYS.TASKS);
  localStorage.removeItem(STORAGE_KEYS.CHECKPOINTS);
  localStorage.removeItem(STORAGE_KEYS.SESSIONS);
  localStorage.removeItem(STORAGE_KEYS.SETTINGS);
  localStorage.removeItem(STORAGE_KEYS.STATS);
  initializeDatabaseIfEmpty();
}

