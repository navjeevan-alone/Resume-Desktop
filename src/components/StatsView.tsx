import React, { useMemo } from 'react';
import { 
  Zap, 
  Flame, 
  Clock, 
  CheckCircle2, 
  Target, 
  PlayCircle, 
  Award, 
  TrendingUp,
  X,
  Download,
  FileSpreadsheet,
  Calendar
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  CartesianGrid, 
  Cell 
} from 'recharts';
import { ProductivityStats } from '../types.ts';
import { 
  MILESTONES_DEFINITIONS, 
  getHeatmapData, 
  exportDatabaseBackup, 
  exportSessionsToCSV 
} from '../lib/storage.ts';

interface StatsViewProps {
  stats: ProductivityStats;
  onClose: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({ stats, onClose }) => {
  const heatmapData = useMemo(() => getHeatmapData(), []);

  // Format seconds into readable string
  const formatTime = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return '0m';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
  };

  // Generate last 7 days chart data for Recharts
  const last7DaysData = useMemo(() => {
    const days: { day: string; fullDate: string; hours: number; rawSeconds: number }[] = [];
    const today = new Date();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const seconds = heatmapData[dateStr] || 0;
      const hours = Math.round((seconds / 3600) * 10) / 10; // 1 decimal place

      days.push({
        day: i === 0 ? 'Today' : dayNames[d.getDay()],
        fullDate: dateStr,
        hours,
        rawSeconds: seconds,
      });
    }
    return days;
  }, [heatmapData]);

  // Generate last 12 weeks (84 days) calendar array
  const calendarDays = useMemo(() => {
    const days: { dateStr: string; dayOfWeek: number; seconds: number; level: number }[] = [];
    const today = new Date();
    
    // Compute starting day 83 days ago
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const seconds = heatmapData[dateStr] || 0;
      
      // Determine level: 0 = none, 1 = 1-25m, 2 = 25m-60m, 3 = 1h-2h, 4 = >2h
      let level = 0;
      if (seconds > 0 && seconds < 1500) level = 1;
      else if (seconds >= 1500 && seconds < 3600) level = 2;
      else if (seconds >= 3600 && seconds < 7200) level = 3;
      else if (seconds >= 7200) level = 4;

      days.push({
        dateStr,
        dayOfWeek: d.getDay(),
        seconds,
        level,
      });
    }
    return days;
  }, [heatmapData]);

  const unlockedSet = useMemo(() => new Set(stats.unlockedMilestoneIds || []), [stats.unlockedMilestoneIds]);

  const handleExportJSON = () => {
    const jsonStr = exportDatabaseBackup();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resume-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    const csvStr = exportSessionsToCSV();
    const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resume-sessions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderMilestoneIcon = (iconName: string, isUnlocked: boolean) => {
    const size = 18;
    const colorClass = isUnlocked ? 'text-[#A78BFA]' : 'text-[#71717A]';
    switch (iconName) {
      case 'PlayCircle': return <PlayCircle size={size} className={colorClass} />;
      case 'Zap': return <Zap size={size} className={colorClass} />;
      case 'Target': return <Target size={size} className={colorClass} />;
      case 'CheckCircle2': return <CheckCircle2 size={size} className={colorClass} />;
      case 'Flame': return <Flame size={size} className={colorClass} />;
      case 'Clock': return <Clock size={size} className={colorClass} />;
      default: return <Award size={size} className={colorClass} />;
    }
  };

  return (
    <div className="flex flex-col p-6 sm:p-8 max-w-2xl mx-auto w-full animate-fadeIn text-left">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#151517] border border-[#27272A] flex items-center justify-center text-[#A78BFA]">
            <TrendingUp size={18} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Flow & Consistency</h1>
            <p className="text-xs text-[#A1A1AA]">Gentle metrics and 7-day focus trends to keep momentum.</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Export Data Actions */}
          <button
            onClick={handleExportCSV}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151517] border border-[#27272A] hover:border-[#3F3F46] text-xs font-medium text-white transition-colors cursor-pointer"
            title="Export activity logs as CSV spreadsheet"
          >
            <FileSpreadsheet size={13} className="text-[#4ADE80]" />
            <span>CSV</span>
          </button>

          <button
            onClick={handleExportJSON}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#151517] border border-[#27272A] hover:border-[#3F3F46] text-xs font-medium text-white transition-colors cursor-pointer"
            title="Export full local backup as JSON"
          >
            <Download size={13} className="text-[#A78BFA]" />
            <span>Export Data</span>
          </button>

          <button
            onClick={onClose}
            className="text-[#71717A] hover:text-white p-2 rounded-lg hover:bg-[#1C1C1F] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="space-y-4 max-h-[72vh] overflow-y-auto pr-1">
        {/* Top 3 KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Card 1: Resumption Velocity */}
          <div className="bg-[#151517] border border-[#27272A] rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-[#71717A] mb-2">
              <span className="uppercase tracking-wider font-semibold">Resumption Delay</span>
              <Zap size={14} className="text-[#A78BFA]" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-white">
                {stats.averageResumptionSeconds > 0 ? `${stats.averageResumptionSeconds}s` : '—'}
              </div>
              <p className="text-[11px] text-[#A1A1AA] mt-1">
                {stats.fastestResumptionSeconds !== null && stats.fastestResumptionSeconds <= 30 ? (
                  <span className="text-[#4ADE80] font-medium">Fastest: {stats.fastestResumptionSeconds}s (Instant)</span>
                ) : (
                  'Launch-to-resume average'
                )}
              </p>
            </div>
          </div>

          {/* Card 2: Clean Shutdown Streak */}
          <div className="bg-[#151517] border border-[#27272A] rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-[#71717A] mb-2">
              <span className="uppercase tracking-wider font-semibold">Clean Wrap-Ups</span>
              <Flame size={14} className="text-[#F59E0B]" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-white flex items-baseline gap-1.5">
                <span>{stats.cleanShutdownStreak}</span>
                <span className="text-xs text-[#71717A] font-normal font-sans">days</span>
              </div>
              <p className="text-[11px] text-[#A1A1AA] mt-1">
                Declared next action before closing
              </p>
            </div>
          </div>

          {/* Card 3: Total Declared Focus */}
          <div className="bg-[#151517] border border-[#27272A] rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-[#71717A] mb-2">
              <span className="uppercase tracking-wider font-semibold">Total Focused Time</span>
              <Clock size={14} className="text-[#4ADE80]" />
            </div>
            <div>
              <div className="text-2xl font-bold font-mono text-white">
                {formatTime(stats.totalFocusedSeconds)}
              </div>
              <p className="text-[11px] text-[#A1A1AA] mt-1">
                Declared active work sessions
              </p>
            </div>
          </div>
        </div>

        {/* 7-Day Focused Hours Recharts Bar Chart */}
        <div className="bg-[#151517] border border-[#27272A] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-1.5">
              <Calendar size={14} className="text-[#A78BFA]" />
              <span className="font-semibold text-white uppercase tracking-wider">
                Daily Focused Hours (Last 7 Days)
              </span>
            </div>
            <span className="text-[11px] text-[#71717A] font-mono">
              Consistency tracker
            </span>
          </div>

          <div className="h-44 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={last7DaysData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272A" vertical={false} />
                <XAxis 
                  dataKey="day" 
                  stroke="#71717A" 
                  fontSize={11} 
                  tickLine={false} 
                  axisLine={{ stroke: '#27272A' }} 
                />
                <YAxis 
                  stroke="#71717A" 
                  fontSize={11} 
                  tickLine={false} 
                  axisLine={false}
                  unit="h"
                  domain={[0, 'auto']}
                />
                <Tooltip 
                  cursor={{ fill: '#1C1C1F', opacity: 0.6 }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-[#0C0C0D] border border-[#27272A] p-2 rounded-lg text-xs shadow-xl text-left">
                          <p className="text-[#71717A] text-[10px]">{data.fullDate} ({data.day})</p>
                          <p className="text-white font-mono font-semibold text-sm">
                            {data.hours} hours <span className="text-[11px] font-normal text-[#A1A1AA]">({formatTime(data.rawSeconds)})</span>
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                  {last7DaysData.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={entry.day === 'Today' ? '#A78BFA' : (entry.hours > 0 ? '#8B5CF6' : '#27272A')} 
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Focus Heatmap (GitHub Style, 12 Weeks) */}
        <div className="bg-[#151517] border border-[#27272A] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-white uppercase tracking-wider">
              12-Week Focus Intensity
            </span>
            <div className="flex items-center gap-1.5 text-[10px] text-[#71717A]">
              <span>Less</span>
              <span className="w-2.5 h-2.5 rounded-xs bg-[#1C1C1F] border border-[#27272A]" />
              <span className="w-2.5 h-2.5 rounded-xs bg-[#6D28D9]/40" />
              <span className="w-2.5 h-2.5 rounded-xs bg-[#7C3AED]/70" />
              <span className="w-2.5 h-2.5 rounded-xs bg-[#8B5CF6]" />
              <span className="w-2.5 h-2.5 rounded-xs bg-[#A78BFA]" />
              <span>More</span>
            </div>
          </div>

          {/* Heatmap Grid */}
          <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto py-1">
            {calendarDays.map((day) => {
              let bg = 'bg-[#1C1C1F] border border-[#27272A]';
              if (day.level === 1) bg = 'bg-[#6D28D9]/40 border border-[#7C3AED]/30';
              if (day.level === 2) bg = 'bg-[#7C3AED]/70 border border-[#8B5CF6]/40';
              if (day.level === 3) bg = 'bg-[#8B5CF6]';
              if (day.level === 4) bg = 'bg-[#A78BFA]';

              return (
                <div
                  key={day.dateStr}
                  className={`w-3.5 h-3.5 rounded-xs transition-transform hover:scale-125 ${bg}`}
                  title={`${day.dateStr}: ${formatTime(day.seconds)} declared focus`}
                />
              );
            })}
          </div>

          <p className="text-[11px] text-[#71717A] mt-3">
            Offline and private. Only records declared active work sessions. Weekends without work do not break streak momentum.
          </p>
        </div>

        {/* Milestones Shelf */}
        <div className="bg-[#151517] border border-[#27272A] rounded-xl p-4">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Award size={14} className="text-[#A78BFA]" />
              <span>Deep Work Milestones</span>
            </span>
            <span className="text-[#71717A] text-[11px]">
              {unlockedSet.size} of {MILESTONES_DEFINITIONS.length} unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {MILESTONES_DEFINITIONS.map((m) => {
              const isUnlocked = unlockedSet.has(m.id);

              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-lg border transition-all flex items-start gap-3 ${
                    isUnlocked
                      ? 'bg-[#1C1C1F] border-[#A78BFA]/40 shadow-xs'
                      : 'bg-[#0C0C0D] border-[#27272A]/70 opacity-60'
                  }`}
                >
                  <div className={`p-2 rounded-md ${isUnlocked ? 'bg-[#A78BFA]/10' : 'bg-[#151517]'}`}>
                    {renderMilestoneIcon(m.icon, isUnlocked)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={`text-xs font-semibold ${isUnlocked ? 'text-white' : 'text-[#A1A1AA]'}`}>
                        {m.title}
                      </span>
                      {isUnlocked && (
                        <span className="text-[9px] bg-[#A78BFA]/20 text-[#A78BFA] px-1.5 py-0.2 rounded font-mono font-medium">
                          Achieved
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#71717A] line-clamp-2 leading-relaxed">
                      {m.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
