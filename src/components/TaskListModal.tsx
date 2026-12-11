import React, { useState } from 'react';
import { 
  Play, 
  Plus, 
  CheckCircle2, 
  Trash2, 
  Clock, 
  Calendar, 
  X, 
  Repeat, 
  GripVertical, 
  Flame, 
  Copy, 
  Check, 
  FileCode, 
  ListChecks, 
  ChevronDown, 
  ChevronRight,
  AlertCircle,
  Sparkles
} from 'lucide-react';
import { Task, Checkpoint, RecurrenceType, TaskPriority, Subtask } from '../types.ts';
import { playGentleClick } from '../lib/desktop.ts';
import { 
  YAML_EXAMPLE_TEMPLATE, 
  importTasksFromYAML, 
  addSubtask, 
  toggleSubtask, 
  deleteSubtask 
} from '../lib/storage.ts';

interface TaskListModalProps {
  tasks: Task[];
  checkpointsMap: Record<string, Checkpoint | null>;
  totalTimeMap: Record<string, number>;
  activeTaskId?: string;
  onResumeTask: (taskId: string) => void;
  onCreateTask: (title: string, recurrence?: RecurrenceType, priority?: TaskPriority) => void;
  onCompleteTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onTogglePriority: (taskId: string) => void;
  onReorderTasks: (orderedTaskIds: string[]) => void;
  onClose: () => void;
  onDataReload: () => void;
  soundEnabled: boolean;
}

export const TaskListModal: React.FC<TaskListModalProps> = ({
  tasks,
  checkpointsMap,
  totalTimeMap,
  activeTaskId,
  onResumeTask,
  onCreateTask,
  onCompleteTask,
  onDeleteTask,
  onTogglePriority,
  onReorderTasks,
  onClose,
  onDataReload,
  soundEnabled,
}) => {
  // Input mode: 'single' (UI form) or 'yaml' (bulk textarea)
  const [inputMode, setInputMode] = useState<'single' | 'yaml'>('single');

  // Single task state
  const [newTitle, setNewTitle] = useState('');
  const [newRecurrence, setNewRecurrence] = useState<RecurrenceType>('none');
  const [newPriority, setNewPriority] = useState<TaskPriority>('normal');
  const [error, setError] = useState<string | null>(null);

  // YAML/JSON bulk input state
  const [yamlInput, setYamlInput] = useState('');
  const [yamlErrors, setYamlErrors] = useState<string[]>([]);
  const [yamlSuccessMsg, setYamlSuccessMsg] = useState<string | null>(null);
  const [copiedExample, setCopiedExample] = useState(false);

  // Milestone subtasks expand/collapse & inline addition
  const [expandedSubtasks, setExpandedSubtasks] = useState<Record<string, boolean>>({});
  const [newSubtaskTitleMap, setNewSubtaskTitleMap] = useState<Record<string, string>>({});

  // Drag and drop state
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);

  const formatDuration = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return '0m';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
  };

  const formatDate = (isoString: string | null) => {
    if (!isoString) return 'Not yet started';
    const d = new Date(isoString);
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setError('Task title cannot be empty.');
      return;
    }
    if (soundEnabled) playGentleClick();
    onCreateTask(newTitle.trim(), newRecurrence, newPriority);
    setNewTitle('');
    setNewRecurrence('none');
    setNewPriority('normal');
    setError(null);
  };

  const handleCopyExample = async () => {
    try {
      await navigator.clipboard.writeText(YAML_EXAMPLE_TEMPLATE);
      setCopiedExample(true);
      if (soundEnabled) playGentleClick();
      setTimeout(() => setCopiedExample(false), 2200);
    } catch {
      const el = document.createElement('textarea');
      el.value = YAML_EXAMPLE_TEMPLATE;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedExample(true);
      setTimeout(() => setCopiedExample(false), 2200);
    }
  };

  const handleImportYAML = (e: React.FormEvent) => {
    e.preventDefault();
    setYamlErrors([]);
    setYamlSuccessMsg(null);

    const res = importTasksFromYAML(yamlInput);
    if (!res.success) {
      setYamlErrors(res.errors);
      return;
    }

    if (soundEnabled) playGentleClick();
    setYamlSuccessMsg(`Imported ${res.importedCount} task(s) and milestone plan successfully!`);
    setYamlInput('');
    onDataReload();
    setTimeout(() => {
      setYamlSuccessMsg(null);
    }, 4000);
  };

  // Subtask helpers
  const toggleTaskExpansion = (taskId: string) => {
    setExpandedSubtasks(prev => ({
      ...prev,
      [taskId]: !prev[taskId],
    }));
  };

  const handleToggleSubtask = (taskId: string, subtaskId: string) => {
    if (soundEnabled) playGentleClick();
    toggleSubtask(taskId, subtaskId);
    onDataReload();
  };

  const handleAddSubtask = (taskId: string, e: React.FormEvent) => {
    e.preventDefault();
    const title = (newSubtaskTitleMap[taskId] || '').trim();
    if (!title) return;

    if (soundEnabled) playGentleClick();
    addSubtask(taskId, title);
    setNewSubtaskTitleMap(prev => ({ ...prev, [taskId]: '' }));
    onDataReload();
  };

  const handleDeleteSubtask = (taskId: string, subtaskId: string) => {
    if (soundEnabled) playGentleClick();
    deleteSubtask(taskId, subtaskId);
    onDataReload();
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedTaskId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverTaskId !== id) {
      setDragOverTaskId(id);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = draggedTaskId || e.dataTransfer.getData('text/plain');
    if (!sourceId || sourceId === targetId) {
      setDraggedTaskId(null);
      setDragOverTaskId(null);
      return;
    }

    const currentIds = tasks.map(t => t.id);
    const sourceIndex = currentIds.indexOf(sourceId);
    const targetIndex = currentIds.indexOf(targetId);

    if (sourceIndex === -1 || targetIndex === -1) {
      setDraggedTaskId(null);
      setDragOverTaskId(null);
      return;
    }

    const newOrder = [...currentIds];
    const [movedId] = newOrder.splice(sourceIndex, 1);
    newOrder.splice(targetIndex, 0, movedId);

    if (soundEnabled) playGentleClick();
    onReorderTasks(newOrder);

    setDraggedTaskId(null);
    setDragOverTaskId(null);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverTaskId(null);
  };

  return (
    <div className="flex flex-col p-6 sm:p-8 max-w-2xl mx-auto w-full animate-fadeIn text-left">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Task & Milestone Queue</h1>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Break big projects into small chunks, set priorities, or batch-import plans.
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-[#71717A] hover:text-white p-2 rounded-lg hover:bg-[#1C1C1F] transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Input Mode Switcher: UI Single Task vs YAML / JSON Bulk Plan */}
      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => {
            setInputMode('single');
            if (soundEnabled) playGentleClick();
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            inputMode === 'single'
              ? 'bg-white text-[#0C0C0D]'
              : 'bg-[#151517] text-[#A1A1AA] hover:text-white border border-[#27272A]'
          }`}
        >
          <Plus size={14} />
          <span>Single Task</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setInputMode('yaml');
            if (soundEnabled) playGentleClick();
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            inputMode === 'yaml'
              ? 'bg-[#A78BFA] text-[#0C0C0D] font-semibold'
              : 'bg-[#151517] text-[#A1A1AA] hover:text-white border border-[#27272A]'
          }`}
        >
          <FileCode size={14} />
          <span>YAML / Bulk Plan</span>
        </button>
      </div>

      {/* Mode A: Single Task Quick Create Input */}
      {inputMode === 'single' && (
        <form onSubmit={handleCreateSubmit} className="mb-5 bg-[#151517] border border-[#27272A] rounded-xl p-3.5">
          <div className="flex gap-2 mb-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => {
                setNewTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="New task title... (press Enter to create and start)"
              className="flex-1 bg-[#0C0C0D] border border-[#27272A] text-white placeholder-[#71717A] rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-[#A78BFA] transition-colors"
            />
            <button
              type="submit"
              className="bg-white hover:bg-zinc-200 text-[#0C0C0D] font-medium px-4 py-2 rounded-lg text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus size={16} />
              <span className="hidden sm:inline">Add Task</span>
            </button>
          </div>

          {/* Cadence & Priority Selectors */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-[#27272A]/70">
            <div className="flex items-center gap-1.5">
              <span className="text-[#71717A] text-[11px] mr-1 flex items-center gap-1">
                <Repeat size={11} />
                Repeat:
              </span>
              {(['none', 'daily', 'weekdays', 'weekly'] as const).map((cadence) => (
                <button
                  key={cadence}
                  type="button"
                  onClick={() => setNewRecurrence(cadence)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    newRecurrence === cadence
                      ? 'bg-[#A78BFA] text-[#0C0C0D]'
                      : 'bg-[#1C1C1F] text-[#A1A1AA] hover:text-white border border-[#27272A]'
                  }`}
                >
                  {cadence === 'none' ? 'Once' : cadence.charAt(0).toUpperCase() + cadence.slice(1)}
                </button>
              ))}
            </div>

            {/* High Priority Toggle */}
            <button
              type="button"
              onClick={() => setNewPriority(newPriority === 'high' ? 'normal' : 'high')}
              className={`px-2.5 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer border ${
                newPriority === 'high'
                  ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#F87171]'
                  : 'bg-[#1C1C1F] border-[#27272A] text-[#71717A] hover:text-white'
              }`}
            >
              <Flame size={12} className={newPriority === 'high' ? 'text-[#F87171]' : 'text-[#71717A]'} />
              <span>High Priority</span>
            </button>
          </div>
          {error && <p className="text-xs text-[#F87171] mt-1.5">{error}</p>}
        </form>
      )}

      {/* Mode B: YAML / JSON Bulk Textarea Input */}
      {inputMode === 'yaml' && (
        <form onSubmit={handleImportYAML} className="mb-5 bg-[#151517] border border-[#27272A] rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5 text-xs text-white font-medium">
              <FileCode size={14} className="text-[#A78BFA]" />
              <span>Paste Tasks & Milestone Plan (YAML or JSON)</span>
            </div>

            {/* Small Copy to Clipboard button (no bulky example displayed) */}
            <button
              type="button"
              onClick={handleCopyExample}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs transition-colors cursor-pointer border ${
                copiedExample
                  ? 'bg-[#4ADE80]/20 border-[#4ADE80] text-[#4ADE80]'
                  : 'bg-[#1C1C1F] border-[#27272A] hover:border-[#3F3F46] text-[#A1A1AA] hover:text-white'
              }`}
              title="Copy strict YAML template to clipboard"
            >
              {copiedExample ? <Check size={12} /> : <Copy size={12} />}
              <span>{copiedExample ? 'Copied Template!' : 'Copy Example'}</span>
            </button>
          </div>

          <textarea
            value={yamlInput}
            onChange={(e) => {
              setYamlInput(e.target.value);
              if (yamlErrors.length > 0) setYamlErrors([]);
            }}
            placeholder={`tasks:\n  - title: "Build Payment System"\n    priority: high\n    next_action: "Setup Stripe webhook listener"\n    subtasks:\n      - "Setup Stripe webhook listener"\n      - "Implement idempotency keys"\n  - title: "Daily Review"\n    recurrence: weekdays`}
            rows={7}
            className="w-full bg-[#0C0C0D] border border-[#27272A] text-white font-mono text-xs rounded-lg p-3 focus:outline-none focus:border-[#A78BFA] transition-colors resize-y leading-relaxed"
            spellCheck={false}
          />

          <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#27272A]/70">
            <span className="text-[11px] text-[#71717A]">
              Click 'Copy Example' above to grab the format, paste here, edit, and import.
            </span>
            <button
              type="submit"
              className="bg-white hover:bg-zinc-200 text-[#0C0C0D] font-medium px-4 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles size={13} fill="#0C0C0D" />
              <span>Import to Database</span>
            </button>
          </div>

          {/* Feedback & Error display */}
          {yamlSuccessMsg && (
            <div className="mt-2.5 p-2 rounded-lg bg-[#4ADE80]/15 border border-[#4ADE80]/40 text-[#4ADE80] text-xs flex items-center gap-2">
              <Check size={14} />
              <span>{yamlSuccessMsg}</span>
            </div>
          )}

          {yamlErrors.length > 0 && (
            <div className="mt-2.5 p-2.5 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#F87171] text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle size={13} />
                <span>Format errors:</span>
              </div>
              <ul className="list-disc list-inside space-y-0.5 pl-1">
                {yamlErrors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </form>
      )}

      {/* Task List (Drag & Drop Enabled) */}
      <div className="space-y-2.5 max-h-[58vh] overflow-y-auto pr-1">
        {tasks.length === 0 ? (
          <div className="bg-[#151517] border border-[#27272A] rounded-xl p-8 text-center text-[#A1A1AA] text-sm">
            No active tasks. Add a single task or paste a YAML plan above to begin.
          </div>
        ) : (
          tasks.map((task) => {
            const checkpoint = checkpointsMap[task.id];
            const duration = totalTimeMap[task.id] || 0;
            const isActive = task.id === activeTaskId;
            const isHighPriority = task.priority === 'high';
            const isDragging = draggedTaskId === task.id;
            const isDragOver = dragOverTaskId === task.id && !isDragging;

            const subtasks = task.subtasks || [];
            const completedCount = subtasks.filter(s => s.completed).length;
            const totalSubtasks = subtasks.length;
            const isExpanded = Boolean(expandedSubtasks[task.id]);

            return (
              <div
                key={task.id}
                draggable
                onDragStart={(e) => handleDragStart(e, task.id)}
                onDragOver={(e) => handleDragOver(e, task.id)}
                onDrop={(e) => handleDrop(e, task.id)}
                onDragEnd={handleDragEnd}
                className={`bg-[#151517] border rounded-xl p-3.5 transition-all relative ${
                  isDragging ? 'opacity-40 scale-[0.98]' : 'opacity-100'
                } ${
                  isDragOver ? 'border-[#A78BFA] border-t-2 bg-[#1C1C1F]' : ''
                } ${
                  isActive
                    ? 'border-[#A78BFA] bg-[#151517]'
                    : isHighPriority
                    ? 'border-[#EF4444]/40 hover:border-[#EF4444]/70'
                    : 'border-[#27272A] hover:border-[#3F3F46]'
                }`}
              >
                {/* Drag handle & Main content row */}
                <div className="flex items-start gap-2.5">
                  {/* Grip drag handle */}
                  <div 
                    className="mt-1 text-[#71717A] hover:text-white cursor-grab active:cursor-grabbing p-0.5 rounded"
                    title="Drag to reorder"
                  >
                    <GripVertical size={16} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-white text-base truncate">
                        {task.title}
                      </h3>
                      {isActive && (
                        <span className="text-[10px] bg-[#A78BFA]/20 text-[#A78BFA] border border-[#A78BFA]/40 px-1.5 py-0.5 rounded font-medium">
                          Active
                        </span>
                      )}
                      {/* High Priority Indicator Badge */}
                      {isHighPriority && (
                        <span className="inline-flex items-center gap-1 text-[10px] bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#F87171] px-1.5 py-0.5 rounded font-medium">
                          <Flame size={10} className="fill-[#F87171]" />
                          <span>High Priority</span>
                        </span>
                      )}
                      {task.recurrence && task.recurrence !== 'none' && (
                        <span className="inline-flex items-center gap-1 text-[10px] bg-[#1C1C1F] border border-[#27272A] text-[#A78BFA] px-1.5 py-0.5 rounded font-mono">
                          <Repeat size={10} />
                          <span className="capitalize">{task.recurrence}</span>
                        </span>
                      )}

                      {/* Milestone Subtasks Progress Badge */}
                      {totalSubtasks > 0 ? (
                        <button
                          type="button"
                          onClick={() => toggleTaskExpansion(task.id)}
                          className="inline-flex items-center gap-1 text-[10px] bg-[#1C1C1F] hover:bg-[#27272A] border border-[#27272A] text-[#A1A1AA] hover:text-white px-2 py-0.5 rounded font-mono cursor-pointer transition-colors"
                          title="View / manage stepwise milestone breakdown"
                        >
                          <ListChecks size={11} className={completedCount === totalSubtasks ? 'text-[#4ADE80]' : 'text-[#A78BFA]'} />
                          <span>{completedCount}/{totalSubtasks} steps</span>
                          {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleTaskExpansion(task.id)}
                          className="inline-flex items-center gap-1 text-[10px] bg-[#1C1C1F] hover:bg-[#27272A] border border-[#27272A]/70 text-[#71717A] hover:text-white px-2 py-0.5 rounded cursor-pointer transition-colors"
                          title="Break big task into small milestone chunks"
                        >
                          <Plus size={10} />
                          <span>Break into steps</span>
                        </button>
                      )}
                    </div>

                    {/* Next Action */}
                    {checkpoint?.next_action ? (
                      <p className="text-xs text-[#A1A1AA] flex items-baseline gap-1.5 line-clamp-2">
                        <span className="text-[#A78BFA] font-medium shrink-0">Next:</span>
                        <span className="text-white">{checkpoint.next_action}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-[#71717A] italic">No next action recorded</p>
                    )}
                  </div>

                  {/* Actions column */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* High Priority Toggle */}
                    <button
                      onClick={() => {
                        if (soundEnabled) playGentleClick();
                        onTogglePriority(task.id);
                      }}
                      className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        isHighPriority
                          ? 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#F87171]'
                          : 'bg-[#1C1C1F] border-[#27272A] text-[#71717A] hover:text-white'
                      }`}
                      title={isHighPriority ? "Remove High Priority" : "Mark as High Priority"}
                    >
                      <Flame size={14} className={isHighPriority ? 'fill-[#F87171]' : ''} />
                    </button>

                    {/* Quick Resume Button */}
                    <button
                      onClick={() => {
                        if (soundEnabled) playGentleClick();
                        onResumeTask(task.id);
                      }}
                      className="bg-white hover:bg-zinc-200 text-[#0C0C0D] font-medium px-3.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                    >
                      <Play size={13} fill="#0C0C0D" />
                      <span>{isActive ? 'Continue' : 'Resume'}</span>
                    </button>
                  </div>
                </div>

                {/* Inline Milestone Subtasks Panel (Expandable) */}
                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-[#27272A] pl-6 animate-fadeIn">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <ListChecks size={13} className="text-[#A78BFA]" />
                        <span>Stepwise Milestone Plan</span>
                      </span>
                      {totalSubtasks > 0 && (
                        <span className="text-[11px] text-[#A1A1AA] font-mono">
                          {Math.round((completedCount / totalSubtasks) * 100)}% complete
                        </span>
                      )}
                    </div>

                    {/* Progress Bar */}
                    {totalSubtasks > 0 && (
                      <div className="w-full bg-[#1C1C1F] h-1.5 rounded-full overflow-hidden mb-2.5">
                        <div
                          className="h-full bg-[#A78BFA] transition-all duration-300"
                          style={{ width: `${(completedCount / totalSubtasks) * 100}%` }}
                        />
                      </div>
                    )}

                    {/* Subtasks List */}
                    <div className="space-y-1.5 mb-2.5">
                      {subtasks.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between gap-2 p-1.5 rounded bg-[#1C1C1F] border border-[#27272A]/70 text-xs"
                        >
                          <label className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={st.completed}
                              onChange={() => handleToggleSubtask(task.id, st.id)}
                              className="accent-[#A78BFA] cursor-pointer"
                            />
                            <span className={`truncate ${st.completed ? 'line-through text-[#71717A]' : 'text-white'}`}>
                              {st.title}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubtask(task.id, st.id)}
                            className="text-[#71717A] hover:text-[#F87171] p-0.5 rounded cursor-pointer"
                            title="Delete step"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Quick Add Subtask Input */}
                    <form onSubmit={(e) => handleAddSubtask(task.id, e)} className="flex gap-1.5">
                      <input
                        type="text"
                        value={newSubtaskTitleMap[task.id] || ''}
                        onChange={(e) => setNewSubtaskTitleMap({ ...newSubtaskTitleMap, [task.id]: e.target.value })}
                        placeholder="Add a small chunk / step..."
                        className="flex-1 bg-[#0C0C0D] border border-[#27272A] text-white text-xs rounded px-2.5 py-1 focus:outline-none focus:border-[#A78BFA]"
                      />
                      <button
                        type="submit"
                        className="bg-[#27272A] hover:bg-[#3F3F46] text-white px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} />
                        <span>Add</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* Footer metadata & secondary actions */}
                <div className="pt-2 mt-2 border-t border-[#27272A]/70 flex items-center justify-between text-xs text-[#71717A] pl-6">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-white">
                      <Clock size={11} className="text-[#A78BFA]" />
                      <span className="font-mono">{formatDuration(duration)}</span>
                    </span>
                    <span>•</span>
                    <span className="text-[#A1A1AA]">
                      Status: <span className="text-[#4ADE80]">Incomplete</span>
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1 truncate max-w-[140px] sm:max-w-none">
                      <Calendar size={11} />
                      <span>{formatDate(task.last_worked_at)}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onCompleteTask(task.id)}
                      className="p-1 text-[#71717A] hover:text-[#4ADE80] transition-colors rounded hover:bg-[#1C1C1F] cursor-pointer"
                      title="Mark task completed"
                    >
                      <CheckCircle2 size={15} />
                    </button>
                    <button
                      onClick={() => onDeleteTask(task.id)}
                      className="p-1 text-[#71717A] hover:text-[#F87171] transition-colors rounded hover:bg-[#1C1C1F] cursor-pointer"
                      title="Delete task"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
