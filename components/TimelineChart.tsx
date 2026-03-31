'use client';

import { useState, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Check } from 'lucide-react';

interface Milestone {
  id?: string;
  title: string;
  targetDate: Date | string;
  completed: boolean;
}

interface TimelineChartProps {
  estimatedMonths: number;
  milestones: Milestone[];
  userId?: string;
  onMilestonesUpdate?: (updatedMilestones: Milestone[], newEstimate: number) => void;
}

export default function TimelineChart({
  estimatedMonths: initialEstimate,
  milestones,
  userId,
  onMilestonesUpdate,
}: TimelineChartProps) {
  const [localMilestones, setLocalMilestones] = useState<Milestone[]>(milestones);
  const [estimatedMonths, setEstimatedMonths] = useState(initialEstimate);
  const [isUpdating, setIsUpdating] = useState(false);

  // Calculate completed percentage
  const completedCount = localMilestones.filter((m) => m.completed).length;
  const totalMilestones = localMilestones.length;
  const completionPercentage =
    totalMilestones > 0 ? Math.round((completedCount / totalMilestones) * 100) : 0;

  // Calculate remaining months dynamically
  const calculateRemainingMonths = useCallback((completed: number, total: number) => {
    if (total === 0) return initialEstimate;
    const ratio = (total - completed) / total;
    const remaining = Math.ceil(initialEstimate * ratio);
    return Math.max(1, remaining);
  }, [initialEstimate]);

  // Handle milestone completion toggle
  const handleToggleMilestone = async (index: number) => {
    const updatedMilestones = [...localMilestones];
    updatedMilestones[index].completed = !updatedMilestones[index].completed;

    const newCompletedCount = updatedMilestones.filter((m) => m.completed).length;
    const newEstimate = calculateRemainingMonths(newCompletedCount, totalMilestones);

    setLocalMilestones(updatedMilestones);
    setEstimatedMonths(newEstimate);

    // Call parent callback if provided
    if (onMilestonesUpdate) {
      onMilestonesUpdate(updatedMilestones, newEstimate);
    }

    // Update analytics in backend
    if (userId) {
      setIsUpdating(true);
      try {
        await fetch('/api/analytics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            milestones: updatedMilestones,
            estimatedTimeToGoal: newEstimate,
          }),
        });
      } catch (error) {
        console.error('[v0] Failed to update analytics:', error);
      } finally {
        setIsUpdating(false);
      }
    }
  };

  // Create dynamic timeline data based on completion
  const timelineData = [
    {
      month: 0,
      progress: completionPercentage,
      label: 'Now',
    },
    {
      month: Math.round(estimatedMonths / 2),
      progress: Math.min(completionPercentage + 30, 100),
      label: `${Math.round(estimatedMonths / 2)}m`,
    },
    {
      month: estimatedMonths,
      progress: 100,
      label: `${estimatedMonths}m`,
    },
  ];

  return (
    <Card className="border-border/40 shadow-sm">
      <CardHeader className="border-b border-border/30 pb-4">
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-lg">Timeline to Goal</CardTitle>
            <p className="text-sm text-muted-foreground mt-2">
              Remaining: <span className="font-semibold text-foreground">{estimatedMonths} months</span>
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-foreground">{completionPercentage}%</div>
            <p className="text-xs text-muted-foreground">Complete</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="space-y-6">
          {/* Dynamic Progress Graph */}
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={timelineData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis
                dataKey="label"
                stroke="var(--muted-foreground)"
                style={{ fontSize: '12px' }}
              />
              <YAxis stroke="var(--muted-foreground)" domain={[0, 100]} style={{ fontSize: '12px' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--background)',
                  border: '1px solid var(--border)',
                  borderRadius: '6px',
                }}
                formatter={(value) => [`${value}%`, 'Progress']}
              />
              <Line
                type="monotone"
                dataKey="progress"
                stroke="var(--foreground)"
                strokeWidth={3}
                dot={{
                  fill: 'var(--foreground)',
                  r: 5,
                }}
                activeDot={{ r: 7 }}
              />
            </LineChart>
          </ResponsiveContainer>

          {/* Progress Bar */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-semibold">Overall Progress</span>
              <span className="text-xs text-muted-foreground">
                {completedCount} of {totalMilestones} milestones
              </span>
            </div>
            <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
              <div
                className="bg-foreground h-full rounded-full transition-all duration-500"
                style={{ width: `${completionPercentage}%` }}
              />
            </div>
          </div>

          {/* Interactive Milestones */}
          {localMilestones.length > 0 && (
            <div>
              <h4 className="font-semibold text-sm mb-3">Milestones</h4>
              <div className="space-y-2">
                {localMilestones.map((milestone, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleToggleMilestone(idx)}
                    disabled={isUpdating}
                    className={`w-full text-left flex items-center gap-3 p-3 rounded-lg transition-all ${
                      milestone.completed
                        ? 'bg-muted/50 border border-border/30'
                        : 'bg-background border border-border/20 hover:border-border/50'
                    } disabled:opacity-50`}
                  >
                    <div
                      className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                        milestone.completed
                          ? 'bg-foreground border-foreground'
                          : 'border-border/40'
                      }`}
                    >
                      {milestone.completed && <Check className="w-3 h-3 text-background" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          milestone.completed ? 'line-through text-muted-foreground' : 'text-foreground'
                        }`}
                      >
                        {milestone.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(milestone.targetDate).toLocaleDateString()}
                      </p>
                    </div>
                    {milestone.completed && (
                      <span className="text-xs font-semibold text-foreground">Done</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Empty State */}
          {localMilestones.length === 0 && (
            <div className="text-center py-6">
              <p className="text-sm text-muted-foreground">
                No milestones yet. Ask your AI advisor to generate a career path!
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
