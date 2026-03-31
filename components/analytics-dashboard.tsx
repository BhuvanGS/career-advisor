'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { Spinner } from '@/components/ui/spinner';
import { TrendingUp, Target, Award, Clock, ChevronRight } from 'lucide-react';

interface AnalyticsDashboardProps {
  userId: string;
  userProfile: any;
}

export function AnalyticsDashboard({ userId, userProfile }: AnalyticsDashboardProps) {
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const response = await fetch(`/api/analytics?userId=${userId}`);
        const data = await response.json();
        const analyticsData = data.analytics || data;
        
        // If no analytics exist, generate sample data
        if (!analyticsData.skillProgression || analyticsData.skillProgression.length === 0) {
          const sampleData = generateSampleAnalytics(userProfile);
          await fetch('/api/analytics', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId, ...sampleData }),
          });
          setAnalytics(sampleData);
        } else {
          setAnalytics(analyticsData);
        }
      } catch (error) {
        console.error('[v0] Fetch analytics error:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAnalytics();
  }, [userId, userProfile]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spinner />
      </div>
    );
  }

  if (!analytics) {
    return <div>Failed to load analytics</div>;
  }

  const skillData = (analytics.skillProgression || []).map((skill: any) => ({
    name: skill.skill,
    current: skill.currentLevel,
    target: skill.targetLevel,
  }));

  const pathData = (analytics.pathStages || []).map((stage: any, idx: number) => ({
    stage: idx + 1,
    name: stage.stage || stage.description || `Stage ${idx + 1}`,
    timeline: stage.estimatedTimeline || stage.estimatedMonths || 0,
    progress: stage.progress || 0,
  }));

  const overallProgress = Math.round(pathData.reduce((acc: number, path: any) => acc + path.progress, 0) / Math.max(pathData.length, 1));
  
  const yearsToGoal = Math.ceil((analytics.estimatedTimeToGoal || 12) / 12);
  
  const timelineData = pathData.map((stage: any, idx: number) => ({
    stage: `Stage ${idx + 1}`,
    progress: stage.progress,
    cumulative: pathData.slice(0, idx + 1).reduce((acc: number, s: any) => acc + s.progress, 0) / (idx + 1),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Your Career Analytics</h2>
        <p className="text-muted-foreground mt-1">Track your progress toward {userProfile?.careerGoal}</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-500 rounded-lg">
                <Target className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Goal Timeline</p>
                <p className="text-2xl font-bold text-blue-600">{yearsToGoal} years</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500 rounded-lg">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Overall Progress</p>
                <p className="text-2xl font-bold text-emerald-600">{overallProgress}%</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-gradient-to-br from-purple-50 to-pink-50 border-purple-100">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-500 rounded-lg">
                <Award className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Milestones</p>
                <p className="text-2xl font-bold text-purple-600">{analytics.milestones?.length || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Timeline Chart */}
        <Card className="border-border/40 shadow-lg lg:col-span-2">
          <CardHeader className="border-b border-border/30 pb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-500" />
              <CardTitle className="text-xl">Career Progress Timeline</CardTitle>
            </div>
            <CardDescription>
              {analytics.estimatedTimeToGoal || 12} months journey to {userProfile?.careerGoal}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            {pathData.length > 0 ? (
              <div className="space-y-6">
                {/* Area Chart */}
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={timelineData}>
                    <defs>
                      <linearGradient id="progressGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="stage" stroke="#6b7280" style={{ fontSize: '12px' }} />
                    <YAxis stroke="#6b7280" />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '8px' }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="cumulative" 
                      stroke="#3b82f6" 
                      strokeWidth={3}
                      fillOpacity={1} 
                      fill="url(#progressGradient)" 
                      name="Progress %"
                    />
                  </AreaChart>
                </ResponsiveContainer>
                
                {/* Overall Progress Bar */}
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">Overall Journey Progress</span>
                    <span className="text-blue-600 font-bold">{overallProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                    <div 
                      className="bg-gradient-to-r from-blue-500 to-indigo-600 h-3 rounded-full transition-all duration-1000 ease-out"
                      style={{ width: `${overallProgress}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-[200px] text-muted-foreground">
                No timeline data available yet
              </div>
            )}
          </CardContent>
        </Card>

        {/* Skill Progression */}
        <Card className="border-border/40 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="border-b border-border/30 pb-4">
            <CardTitle className="text-xl">Skill Progression</CardTitle>
            <CardDescription>Current vs Target Level</CardDescription>
          </CardHeader>
          <CardContent>
            {skillData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={skillData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" stroke="#6b7280" style={{ fontSize: '12px' }} />
                  <YAxis stroke="#6b7280" />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb' }} />
                  <Legend />
                  <Bar dataKey="current" fill="#1f2937" name="Current Level" />
                  <Bar dataKey="target" fill="#d1d5db" name="Target Level" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-300 text-muted-foreground">
                No skill data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Time to Goal */}
        <Card className="border-border/40 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="border-b border-border/30 pb-4">
            <CardTitle className="text-xl">Timeline to Goal</CardTitle>
            <CardDescription>{analytics.estimatedTimeToGoal || 12} months estimated</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="relative pt-1">
                <div className="flex mb-2 items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold inline-block py-1 px-2 uppercase rounded-full text-foreground bg-muted">
                      Progress
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-semibold inline-block text-foreground">
                      {Math.round(pathData.reduce((acc: number, path: any) => acc + path.progress, 0) / Math.max(pathData.length, 1))}%
                    </span>
                  </div>
                </div>
                <div className="overflow-hidden h-2 mb-4 text-xs flex rounded bg-muted">
                  <div
                    style={{
                      width: `${Math.min(100, Math.round(pathData.reduce((acc: number, path: any) => acc + path.progress, 0) / Math.max(pathData.length, 1)))}%`,
                    }}
                    className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-foreground"
                  />
                </div>
              </div>
              <div className="text-sm text-muted-foreground">
                <p>Estimated time to achieve your goal: <strong>{analytics.estimatedTimeToGoal || 12} months</strong></p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Career Path Stages */}
      <Card className="border-border/40 shadow-lg lg:col-span-2">
        <CardHeader className="border-b border-border/30 pb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-gradient-to-br from-orange-400 to-red-500 rounded-lg">
              <ChevronRight className="w-5 h-5 text-white" />
            </div>
            <div>
              <CardTitle className="text-xl">Your Career Roadmap</CardTitle>
              <CardDescription>Step-by-step journey to {userProfile?.careerGoal}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="space-y-4">
            {pathData.length > 0 ? (
              pathData.map((path: any, idx: number) => (
                <div 
                  key={idx} 
                  className="relative flex items-start gap-4 p-4 rounded-xl border border-gray-100 hover:border-blue-200 hover:shadow-md transition-all duration-300 bg-gradient-to-r from-white to-gray-50"
                >
                  {/* Stage Number Badge */}
                  <div className={`
                    flex items-center justify-center w-12 h-12 rounded-xl font-bold text-lg flex-shrink-0
                    ${path.progress > 0 
                      ? 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg' 
                      : 'bg-gray-100 text-gray-500'}
                  `}>
                    {path.stage}
                  </div>
                  
                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <p className="font-semibold text-foreground text-lg leading-tight mb-1">
                          {path.name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Duration: <span className="font-medium text-orange-600">{path.timeline} months</span>
                        </p>
                      </div>
                      <div className={`
                        px-3 py-1 rounded-full text-sm font-bold
                        ${path.progress >= 100 
                          ? 'bg-green-100 text-green-700' 
                          : path.progress > 0 
                            ? 'bg-blue-100 text-blue-700' 
                            : 'bg-gray-100 text-gray-600'}
                      `}>
                        {path.progress}%
                      </div>
                    </div>
                    
                    {/* Progress Bar */}
                    <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                      <div 
                        className={`
                          h-2.5 rounded-full transition-all duration-700 ease-out
                          ${path.progress >= 100 
                            ? 'bg-gradient-to-r from-green-400 to-green-600' 
                            : path.progress > 0 
                              ? 'bg-gradient-to-r from-blue-400 to-indigo-600' 
                              : 'bg-gray-300'}
                        `}
                        style={{ width: `${path.progress}%` }}
                      />
                    </div>
                  </div>
                  
                  {/* Connector Line (except for last item) */}
                  {idx < pathData.length - 1 && (
                    <div className="absolute left-[2.25rem] top-[4.5rem] w-0.5 h-6 bg-gradient-to-b from-gray-300 to-gray-200" />
                  )}
                </div>
              ))
            ) : (
              <div className="text-center text-muted-foreground py-12 bg-gray-50 rounded-xl">
                <div className="mb-4">
                  <div className="w-16 h-16 bg-gray-200 rounded-full flex items-center justify-center mx-auto">
                    <ChevronRight className="w-8 h-8 text-gray-400" />
                  </div>
                </div>
                <p className="text-lg font-medium mb-2">No career path stages defined yet</p>
                <p className="text-sm">Ask your AI advisor to create one!</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function generateSampleAnalytics(userProfile: any) {
  const skills = userProfile?.skills || ['Communication', 'Leadership', 'Technical Skills'];
  
  return {
    skillProgression: skills.slice(0, 4).map((skill: string) => ({
      skill,
      currentLevel: Math.floor(Math.random() * 3) + 2,
      targetLevel: 5,
      learningStartDate: '2024-01-01',
      lastUpdated: new Date().toISOString().split('T')[0],
    })),
    careerPathStages: [
      {
        stage: 'Build Foundation Skills',
        role: userProfile?.currentRole || 'Current Role',
        requiredSkills: skills.slice(0, 2),
        estimatedTimeline: 3,
        completed: true,
      },
      {
        stage: 'Gain Advanced Experience',
        role: 'Mid-Level ' + (userProfile?.careerGoal || 'Professional'),
        requiredSkills: skills,
        estimatedTimeline: 6,
        completed: false,
      },
      {
        stage: 'Achieve Goal Role',
        role: userProfile?.careerGoal || 'Target Role',
        requiredSkills: [...skills, 'Strategic Thinking'],
        estimatedTimeline: 3,
        completed: false,
      },
    ],
    timeToGoal: 12,
  };
}
