import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  BookmarkPlus, 
  CheckCircle2, 
  ArrowLeftRight, 
  Edit3, 
  Check, 
  History, 
  ChevronDown, 
  ChevronUp,
  Timer,
  Bell,
  Sparkles,
  ListCollapse,
  Activity,
  Layers,
  Target,
  ListChecks,
  Trash2,
  Plus
} from 'lucide-react';
import { Task, Checkpoint, WorkSession } from '../types.ts';
import { playGentleClick, playCompletionChime } from '../lib/desktop.ts';
import { getTaskSessions } from '../lib/storage.ts';

interface ActiveWorkViewProps {
  task: Task;
  session: WorkSession;
  latestCheckpoint: Checkpoint | null;
  checkpointHistory: Checkpoint[];
  onPause: () => void;
  onResume: () => void;
  onOpenCheckpointModal: () => void;
  onFinishTask: () => void;
  onSwitchTask: () => void;
  onQuickUpdateNextAction: (actionText: string) => void;
  onHeartbeat: (currentSeconds: number) => void;
  onUpdateTargetDuration: (targetSeconds: number | null) => void;
  onToggleSubtask: (subtaskId: string) => void;
  onAddSubtask: (title: string) => void;
  onDeleteSubtask: (subtaskId: string) => void;
  dailyGoalHours: number;
  todayFocusedSeconds: number;
  soundEnabled: boolean;
}

export const ActiveWorkView: React.FC<ActiveWorkViewProps> = ({
  task,
  session,
  latestCheckpoint,
  checkpointHistory,
  onPause,
  onResume,
  onOpenCheckpointModal,
  onFinishTask,
  onSwitchTask,
  onQuickUpdateNextAction,
  onHeartbeat,
  onUpdateTargetDuration,
  onToggleSubtask,
  onAddSubtask,
  onDeleteSubtask,
  dailyGoalHours,
  todayFocusedSeconds,
  soundEnabled,
}) => {
  // Authoritative elapsed calculation using monotonic / wall-clock delta
  const [displaySeconds, setDisplaySeconds] = useState<number>(session.duration_seconds);
  const [isEditingNextAction, setIsEditingNextAction] = useState<boolean>(false);
  const [quickNextAction, setQuickNextAction] = useState<string>(latestCheckpoint?.next_action || '');
  const [newSubtaskInput, setNewSubtaskInput] = useState<string>('');
  const [showHistoryDrawer, setShowHistoryDrawer] = useState<boolean>(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState<boolean>(false);
  
  // Pomodoro timer target & completion alert
  const [showPomodoroAlert, setShowPomodoroAlert] = useState<boolean>(false);
  const pomodoroCompletedRef = useRef<boolean>(false);

  const isPaused = session.status === 'paused';
  const targetDuration = session.target_duration_seconds;

  // Retrieve all logged sessions for this task
  const taskSessions = getTaskSessions(task.id);
  // Cumulative task time across all completed sessions + current displaySeconds
  const pastSessionsDuration = taskSessions
    .filter(s => s.id !== session.id)
    .reduce((sum, s) => sum + s.duration_seconds, 0);
  const cumulativeTaskTime = pastSessionsDuration + displaySeconds;

  // Sync quick next action input
  useEffect(() => {
    setQuickNextAction(latestCheckpoint?.next_action || '');
  }, [latestCheckpoint?.next_action]);

  // Master monotonic timer loop
  useEffect(() => {
    const updateTimer = () => {
      let currentTotal = session.duration_seconds;
      if (session.status === 'active' && session.last_resumed_at) {
        const lastResumedTime = new Date(session.last_resumed_at).getTime();
        const now = Date.now();
        const deltaSeconds = Math.max(0, Math.floor((now - lastResumedTime) / 1000));
        currentTotal = session.duration_seconds + deltaSeconds;
      }
      setDisplaySeconds(currentTotal);

      // Check for Pomodoro completion
      if (targetDuration && targetDuration > 0 && currentTotal >= targetDuration && !pomodoroCompletedRef.current) {
        pomodoroCompletedRef.current = true;
        setShowPomodoroAlert(true);
        if (soundEnabled) playCompletionChime();
      }
    };

    updateTimer();

    // Check timer every 250ms for smooth display
    const timerInterval = window.setInterval(updateTimer, 250);

    // Heartbeat every 5 seconds to persist progress and catch unexpected computer sleeps
    const heartbeatInterval = window.setInterval(() => {
      if (session.status === 'active' && session.last_resumed_at) {
        const lastResumedTime = new Date(session.last_resumed_at).getTime();
        const deltaSeconds = Math.max(0, Math.floor((Date.now() - lastResumedTime) / 1000));
        onHeartbeat(session.duration_seconds + deltaSeconds);
      }
    }, 5000);

    return () => {
      clearInterval(timerInterval);
      clearInterval(heartbeatInterval);
    };
  }, [session.status, session.last_resumed_at, session.duration_seconds, targetDuration, onHeartbeat, soundEnabled]);

  // Reset pomodoro alert ref if target duration changes
  useEffect(() => {
    if (targetDuration && displaySeconds < targetDuration) {
      pomodoroCompletedRef.current = false;
    }
  }, [targetDuration, displaySeconds]);

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;

    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  };

  const formatShortDuration = (totalSeconds: number) => {
    if (totalSeconds <= 0) return '0m';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const handleTogglePause = () => {
    if (soundEnabled) playGentleClick();
    if (isPaused) {
      onResume();
    } else {
      onPause();
    }
  };

  const handleSaveQuickAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickNextAction.trim()) {
      onQuickUpdateNextAction(quickNextAction.trim());
      setIsEditingNextAction(false);
      if (soundEnabled) playGentleClick();
    }
  };

  const handleConfirmFinish = () => {
    if (soundEnabled) playCompletionChime();
    setShowFinishConfirm(false);
    onFinishTask();
  };

  // SVG Progress Ring calculations
  const ringRadius = 78;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const progressRatio = targetDuration && targetDuration > 0
    ? Math.min(1, displaySeconds / targetDuration)
    : 0;
  const strokeDashoffset = ringCircumference - progressRatio * ringCircumference;

  return (
    <div className="flex flex-col items-center justify-center p-6 sm:p-8 max-w-xl mx-auto w-full animate-fadeIn text-left">
      {/* Top Status & Context */}
      <div className="w-full mb-6">
        <div className="flex items-center justify-between text-xs text-[#71717A] mb-1.5">
          <div className="flex items-center gap-2">
            <span className="uppercase tracking-wider font-semibold">Currently working on</span>
            {task.recurrence && task.recurrence !== 'none' && (
              <span className="text-[10px] bg-[#A78BFA]/15 text-[#A78BFA] px-1.5 py-0.2 rounded font-mono capitalize">
                {task.recurrence}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isPaused ? 'bg-[#FBBF24]' : 'bg-[#4ADE80] animate-pulse'
              }`}
            />
            <span className={isPaused ? 'text-[#FBBF24] font-medium' : 'text-[#4ADE80] font-medium'}>
              {isPaused ? 'Paused' : 'Active Session'}
            </span>
          </div>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-snug">
          {task.title}
        </h1>
      </div>

      {/* Main Work Card */}
      <div className="w-full bg-[#151517] border border-[#27272A] rounded-xl p-6 mb-5 relative transition-all">
        {/* Next Action Box */}
        <div className="bg-[#1C1C1F] border border-[#27272A] rounded-lg p-4 mb-5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs text-[#A78BFA] font-medium uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA]" />
              Next action
            </span>
            {!isEditingNextAction && (
              <button
                onClick={() => setIsEditingNextAction(true)}
                className="text-xs text-[#71717A] hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
                title="Edit next action"
              >
                <Edit3 size={12} />
                <span>Change</span>
              </button>
            )}
          </div>

          {isEditingNextAction ? (
            <form onSubmit={handleSaveQuickAction} className="flex gap-2 mt-2">
              <input
                type="text"
                value={quickNextAction}
                onChange={(e) => setQuickNextAction(e.target.value)}
                placeholder="What exactly are you doing next?"
                className="flex-1 bg-[#0C0C0D] border border-[#A78BFA] text-white text-sm rounded px-3 py-1.5 focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                className="bg-white hover:bg-zinc-200 text-[#0C0C0D] px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Check size={13} />
                <span>Save</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuickNextAction(latestCheckpoint?.next_action || '');
                  setIsEditingNextAction(false);
                }}
                className="text-[#71717A] hover:text-white px-2 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </form>
          ) : (
            <p className="text-sm sm:text-base text-white font-medium leading-relaxed">
              {latestCheckpoint?.next_action ? (
                latestCheckpoint.next_action
              ) : (
                <span className="text-[#71717A] italic font-normal">
                  Click 'Change' or 'Save Checkpoint' to declare your next micro-action.
                </span>
              )}
            </p>
          )}
        </div>

        {/* Stepwise Milestone Plan for Breaking Big Tasks */}
        <div className="bg-[#1C1C1F] border border-[#27272A] rounded-lg p-3.5 mb-5 text-left">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <ListChecks size={14} className="text-[#A78BFA]" />
              <span className="text-xs font-semibold text-white">Stepwise Milestone Plan</span>
            </div>
            {task.subtasks && task.subtasks.length > 0 ? (
              <span className="text-[11px] text-[#A1A1AA] font-mono">
                {task.subtasks.filter(s => s.completed).length}/{task.subtasks.length} steps (
                {Math.round((task.subtasks.filter(s => s.completed).length / task.subtasks.length) * 100)}%)
              </span>
            ) : (
              <span className="text-[11px] text-[#71717A]">No subtasks defined</span>
            )}
          </div>

          {/* Progress Bar */}
          {task.subtasks && task.subtasks.length > 0 && (
            <div className="w-full bg-[#0C0C0D] h-1.5 rounded-full overflow-hidden mb-3 border border-[#27272A]/70">
              <div
                className="h-full bg-gradient-to-r from-[#8B5CF6] to-[#A78BFA] transition-all duration-300"
                style={{
                  width: `${(task.subtasks.filter(s => s.completed).length / task.subtasks.length) * 100}%`
                }}
              />
            </div>
          )}

          {/* Subtasks List */}
          {task.subtasks && task.subtasks.length > 0 && (
            <div className="space-y-1.5 mb-3 max-h-48 overflow-y-auto pr-1">
              {task.subtasks.map((st, idx) => {
                const isNextCandidate = !st.completed && task.subtasks?.filter(s => !s.completed)[0]?.id === st.id;
                return (
                  <div
                    key={st.id}
                    className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-xs transition-colors ${
                      st.completed
                        ? 'bg-[#0C0C0D] border-[#27272A]/60 opacity-60'
                        : isNextCandidate
                        ? 'bg-[#151517] border-[#A78BFA]/50 text-white shadow-xs'
                        : 'bg-[#151517] border-[#27272A] text-white'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={st.completed}
                        onChange={() => {
                          if (soundEnabled) playGentleClick();
                          onToggleSubtask(st.id);
                        }}
                        className="w-3.5 h-3.5 accent-[#A78BFA] cursor-pointer"
                      />
                      <span className="text-[#71717A] font-mono text-[11px] shrink-0">#{idx + 1}</span>
                      <span className={`truncate ${st.completed ? 'line-through text-[#71717A]' : 'text-white font-medium'}`}>
                        {st.title}
                      </span>
                      {isNextCandidate && (
                        <span className="text-[9px] bg-[#A78BFA]/20 text-[#A78BFA] px-1.5 py-0.2 rounded font-mono font-medium shrink-0">
                          Active Step
                        </span>
                      )}
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        if (soundEnabled) playGentleClick();
                        onDeleteSubtask(st.id);
                      }}
                      className="text-[#71717A] hover:text-[#F87171] p-1 rounded hover:bg-[#27272A] transition-colors cursor-pointer"
                      title="Delete step"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Inline Add Step Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newSubtaskInput.trim()) {
                if (soundEnabled) playGentleClick();
                onAddSubtask(newSubtaskInput.trim());
                setNewSubtaskInput('');
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newSubtaskInput}
              onChange={(e) => setNewSubtaskInput(e.target.value)}
              placeholder="Break big task into a small chunk / step..."
              className="flex-1 bg-[#0C0C0D] border border-[#27272A] text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#A78BFA] transition-colors"
            />
            <button
              type="submit"
              className="bg-white hover:bg-zinc-200 text-[#0C0C0D] font-medium px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Plus size={13} />
              <span>Add Step</span>
            </button>
          </form>
        </div>

        {/* Pomodoro Quick Targets Row */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#27272A]/70 text-xs">
          <div className="flex items-center gap-1.5 text-[#71717A]">
            <Timer size={13} className="text-[#A78BFA]" />
            <span className="font-medium">Focus Target:</span>
          </div>
          <div className="flex items-center gap-1">
            {[
              { label: 'Open', target: null },
              { label: '15m', target: 900 },
              { label: '25m', target: 1500 },
              { label: '45m', target: 2700 },
              { label: '60m', target: 3600 },
            ].map(preset => {
              const isSelected = preset.target === targetDuration;
              return (
                <button
                  key={preset.label}
                  onClick={() => {
                    if (soundEnabled) playGentleClick();
                    onUpdateTargetDuration(preset.target);
                  }}
                  className={`px-2.5 py-1 rounded text-xs transition-colors cursor-pointer font-medium ${
                    isSelected
                      ? 'bg-[#A78BFA] text-[#0C0C0D]'
                      : 'bg-[#1C1C1F] text-[#A1A1AA] hover:text-white hover:bg-[#27272A]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Big Monospace Timer with Optional SVG Progress Ring */}
        <div className="relative flex flex-col items-center justify-center py-5 my-2">
          {targetDuration && targetDuration > 0 ? (
            <div className="relative w-48 h-48 flex items-center justify-center">
              {/* Circular SVG Ring */}
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 180 180">
                {/* Background Ring */}
                <circle
                  cx="90"
                  cy="90"
                  r={ringRadius}
                  stroke="#27272A"
                  strokeWidth="6"
                  fill="transparent"
                />
                {/* Active Progress Ring */}
                <circle
                  cx="90"
                  cy="90"
                  r={ringRadius}
                  stroke={displaySeconds >= targetDuration ? '#4ADE80' : '#A78BFA'}
                  strokeWidth="6"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  className="transition-all duration-300 ease-linear"
                />
              </svg>

              {/* Time in center of ring */}
              <div className="absolute inset-0 flex flex-col items-center justify-center select-all">
                <span className="text-xs text-[#71717A] uppercase tracking-widest font-mono mb-1">
                  {displaySeconds >= targetDuration ? 'Target Reached' : 'Session'}
                </span>
                <span className="text-3xl sm:text-4xl font-mono font-bold tracking-tight text-white">
                  {formatTimer(displaySeconds)}
                </span>
                <span className="text-[11px] text-[#A1A1AA] font-mono mt-0.5">
                  Target: {formatShortDuration(targetDuration)}
                </span>
              </div>
            </div>
          ) : (
            /* Standard Open-Ended Timer */
            <div className="text-center py-3">
              <div className="text-xs text-[#71717A] uppercase tracking-widest font-mono mb-1">
                Current Session Time
              </div>
              <div className="text-4xl sm:text-5xl font-mono font-bold tracking-tight text-white select-all">
                {formatTimer(displaySeconds)}
              </div>
              <div className="text-[11px] text-[#71717A] mt-1 font-mono">
                {isPaused ? 'Timer suspended • Press Space to resume' : 'Open-ended focused work session'}
              </div>
            </div>
          )}
        </div>

        {/* Daily Focused Goal Progress Bar (if daily_goal_hours > 0) */}
        {dailyGoalHours > 0 && (() => {
          // Compute live today total = past sessions today + current live session delta
          const liveTodaySeconds = todayFocusedSeconds + (session.status === 'active' && session.last_resumed_at ? Math.max(0, Math.floor((Date.now() - new Date(session.last_resumed_at).getTime()) / 1000)) : 0);
          const goalTotalSeconds = dailyGoalHours * 3600;
          const goalPercentage = Math.min(100, Math.round((liveTodaySeconds / goalTotalSeconds) * 100));

          return (
            <div className="bg-[#1C1C1F] border border-[#27272A] rounded-lg p-3 my-3 text-left">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[#A1A1AA] flex items-center gap-1.5 font-medium">
                  <Target size={13} className="text-[#A78BFA]" />
                  <span>Daily Focus Goal ({dailyGoalHours}h target)</span>
                </span>
                <span className="font-mono text-white text-[11px]">
                  {formatShortDuration(liveTodaySeconds)} / {dailyGoalHours}h ({goalPercentage}%)
                </span>
              </div>

              {/* Progress Track */}
              <div className="w-full bg-[#0C0C0D] rounded-full h-2 overflow-hidden border border-[#27272A]/70">
                <div
                  className={`h-full transition-all duration-300 rounded-full ${
                    goalPercentage >= 100
                      ? 'bg-gradient-to-r from-[#4ADE80] to-[#22c55e]'
                      : 'bg-gradient-to-r from-[#7C3AED] to-[#A78BFA]'
                  }`}
                  style={{ width: `${goalPercentage}%` }}
                />
              </div>
            </div>
          );
        })()}

        {/* Task Activity Summary: Cumulative Time & Sessions Count */}
        <div className="bg-[#0C0C0D] border border-[#27272A] rounded-lg p-3 my-4 flex items-center justify-around text-xs text-left">
          <div>
            <span className="text-[#71717A] block text-[10px] uppercase tracking-wider">Total Accumulated</span>
            <span className="text-white font-mono font-semibold text-sm">{formatShortDuration(cumulativeTaskTime)}</span>
          </div>
          <div className="h-6 w-[1px] bg-[#27272A]" />
          <div>
            <span className="text-[#71717A] block text-[10px] uppercase tracking-wider">Sessions Count</span>
            <span className="text-[#A78BFA] font-mono font-semibold text-sm">
              {Math.max(1, taskSessions.length)} session{taskSessions.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="h-6 w-[1px] bg-[#27272A]" />
          <div>
            <span className="text-[#71717A] block text-[10px] uppercase tracking-wider">Completion Status</span>
            <span className="text-[#4ADE80] font-semibold text-xs">In Progress</span>
          </div>
        </div>

        {/* Primary Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3">
          {/* Pause / Resume Button */}
          <button
            onClick={handleTogglePause}
            className={`h-11 px-4 rounded-lg font-medium text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
              isPaused
                ? 'bg-white text-[#0C0C0D] hover:bg-zinc-200 shadow-sm'
                : 'bg-[#1C1C1F] hover:bg-[#27272A] text-white border border-[#27272A]'
            }`}
          >
            {isPaused ? (
              <>
                <Play size={16} fill="#0C0C0D" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause size={16} />
                <span>Pause</span>
              </>
            )}
            <kbd className="text-[10px] bg-[#27272A] text-[#A1A1AA] px-1.5 py-0.5 rounded font-mono ml-0.5">
              Space
            </kbd>
          </button>

          {/* Save Checkpoint Button */}
          <button
            onClick={onOpenCheckpointModal}
            className="h-11 px-4 rounded-lg font-medium text-sm bg-[#1C1C1F] hover:bg-[#27272A] text-white border border-[#27272A] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            title="Save manual checkpoint"
          >
            <BookmarkPlus size={16} className="text-[#A78BFA]" />
            <span>Checkpoint</span>
            <kbd className="hidden sm:inline-block text-[10px] bg-[#27272A] text-[#A1A1AA] px-1 py-0.5 rounded font-mono">
              Ctrl+S
            </kbd>
          </button>

          {/* Finish Task Button */}
          <button
            onClick={() => setShowFinishConfirm(true)}
            className="h-11 px-4 rounded-lg font-medium text-sm bg-transparent hover:bg-[#1C1C1F] text-[#4ADE80] border border-[#27272A] hover:border-[#4ADE80]/50 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <CheckCircle2 size={16} />
            <span>Finish Task</span>
          </button>
        </div>

        {/* Secondary: Switch Task & Drawer Toggles */}
        <div className="pt-2 flex items-center justify-between text-xs text-[#71717A]">
          <button
            onClick={onSwitchTask}
            className="flex items-center gap-1.5 text-[#A1A1AA] hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeftRight size={13} />
            <span>Switch Task (preserves session)</span>
          </button>

          <button
            onClick={() => setShowHistoryDrawer(!showHistoryDrawer)}
            className="flex items-center gap-1 text-[#71717A] hover:text-white transition-colors cursor-pointer"
          >
            <Activity size={12} />
            <span>Activity Log ({taskSessions.length})</span>
            {showHistoryDrawer ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {/* Activity Log & Checkpoints Drawer */}
      {showHistoryDrawer && (
        <div className="w-full bg-[#151517] border border-[#27272A] rounded-xl p-4 mb-4 text-xs space-y-4 animate-fadeIn">
          {/* Section 1: Work Sessions Log */}
          <div>
            <div className="flex items-center justify-between text-white font-semibold border-b border-[#27272A] pb-2 mb-2">
              <span className="flex items-center gap-1.5">
                <Layers size={13} className="text-[#A78BFA]" />
                <span>Session History Log ({taskSessions.length} sessions)</span>
              </span>
              <span className="font-mono text-[#4ADE80]">{formatShortDuration(cumulativeTaskTime)} total</span>
            </div>

            {taskSessions.length === 0 ? (
              <p className="text-[#71717A] py-1">No completed sessions logged yet. Current active session is running.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {taskSessions.map((s, idx) => {
                  const isCurrent = s.id === session.id;
                  const duration = isCurrent ? displaySeconds : s.duration_seconds;
                  const startDate = new Date(s.started_at);
                  const startStr = startDate.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  const endStr = s.ended_at ? new Date(s.ended_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (isCurrent ? 'Now' : 'Paused');

                  return (
                    <div 
                      key={s.id} 
                      className={`p-2 rounded-lg border text-left flex items-center justify-between text-[11px] ${
                        isCurrent 
                          ? 'bg-[#1C1C1F] border-[#A78BFA]/50 text-white' 
                          : 'bg-[#0C0C0D] border-[#27272A] text-[#A1A1AA]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA]" />
                        <span className="font-semibold text-white">Sitting #{taskSessions.length - idx}</span>
                        <span className="text-[#71717A]">{startStr} – {endStr}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium text-white">{formatShortDuration(duration)}</span>
                        {isCurrent && <span className="text-[9px] bg-[#4ADE80]/20 text-[#4ADE80] px-1 py-0.2 rounded font-mono">Live</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="text-[10px] text-[#71717A] mt-1.5">
              Sessions shorter than 1 minute are automatically pruned to filter out accidental clicks.
            </p>
          </div>

          {/* Section 2: Checkpoints */}
          {checkpointHistory.length > 0 && (
            <div className="pt-2 border-t border-[#27272A]">
              <div className="flex items-center justify-between text-[#A1A1AA] font-semibold mb-2">
                <span className="flex items-center gap-1.5">
                  <BookmarkPlus size={13} className="text-[#A78BFA]" />
                  <span>Checkpoints Saved ({checkpointHistory.length})</span>
                </span>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {checkpointHistory.map((cp, idx) => (
                  <div key={cp.id} className="bg-[#0C0C0D] border border-[#27272A] p-2 rounded-lg text-left">
                    <div className="flex items-center justify-between text-[#71717A] text-[10px] mb-0.5">
                      <span className="font-mono">Checkpoint #{checkpointHistory.length - idx}</span>
                      <span>{new Date(cp.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    {cp.next_action && (
                      <div className="text-white text-[11px] font-medium">
                        <span className="text-[#A78BFA]">Next:</span> {cp.next_action}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Visual Alert Modal on Pomodoro Completion */}
      {showPomodoroAlert && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn text-left">
          <div className="bg-[#151517] border-2 border-[#A78BFA] rounded-xl max-w-sm w-full p-6 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-full bg-[#A78BFA]/20 border border-[#A78BFA] flex items-center justify-center text-[#A78BFA] mx-auto mb-3">
              <Bell size={24} className="animate-bounce" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">Focus Target Completed!</h3>
            <p className="text-xs text-[#A1A1AA] mb-4">
              You completed your <span className="text-white font-semibold">{formatShortDuration(targetDuration || 0)}</span> focus session on <span className="text-[#A78BFA]">"{task.title}"</span>. Take a short breather or keep going.
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => setShowPomodoroAlert(false)}
                className="w-full bg-white text-[#0C0C0D] hover:bg-zinc-200 font-semibold py-2.5 rounded-lg text-xs transition-colors cursor-pointer"
              >
                Continue Working
              </button>
              <button
                onClick={() => {
                  setShowPomodoroAlert(false);
                  onOpenCheckpointModal();
                }}
                className="w-full bg-[#1C1C1F] hover:bg-[#27272A] text-white border border-[#27272A] font-medium py-2 rounded-lg text-xs transition-colors cursor-pointer"
              >
                Save Checkpoint & Rest
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Finish Confirmation Dialog */}
      {showFinishConfirm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#151517] border border-[#27272A] rounded-xl p-5 max-w-sm w-full text-left shadow-2xl animate-scaleIn">
            <h3 className="text-base font-semibold text-white mb-2">Finish this task?</h3>
            <p className="text-sm text-[#A1A1AA] mb-4">
              This will complete <span className="text-white font-medium">"{task.title}"</span>, log all {taskSessions.length} work sittings ({formatShortDuration(cumulativeTaskTime)} accumulated), and return you to startup.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setShowFinishConfirm(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#1C1C1F] cursor-pointer"
              >
                Continue Working
              </button>
              <button
                onClick={handleConfirmFinish}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#4ADE80] text-[#0C0C0D] hover:bg-[#22c55e] transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 size={14} />
                <span>Yes, Complete Task</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
