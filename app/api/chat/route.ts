import { connectToDatabase, Conversation, ConversationMessage, CareerAnalytics } from '@/lib/mongodb';
import { getCareerAdvice, generateCareerPath, generateMilestones } from '@/lib/groq';
import { ObjectId } from 'mongodb';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { db } = await connectToDatabase();
    const body = await req.json();
    const { userId, message, conversationId } = body;

    if (!userId || !message) {
      return NextResponse.json({ error: 'userId and message are required' }, { status: 400 });
    }

    // Fetch user profile for context - use userId as string for lookup
    let userProfile = null;
    try {
      if (ObjectId.isValid(userId)) {
        userProfile = await db.collection('users').findOne({ _id: new ObjectId(userId) });
      }
      // Fallback: try to find by userId directly
      if (!userProfile) {
        userProfile = await db.collection('users').findOne({ userId });
      }
    } catch (e) {
      console.log('[v0] Could not find user profile:', userId);
    }

    let conversation: Conversation | null = null;
    let conversationMessages: ConversationMessage[] = [];

    if (conversationId) {
      try {
        if (ObjectId.isValid(conversationId)) {
          conversation = await db.collection('conversations').findOne({
            _id: new ObjectId(conversationId),
          });
        }
      } catch (e) {
        console.log('[v0] Could not find conversation:', conversationId);
      }
      conversationMessages = conversation?.messages || [];
    }

    // Get AI response from Groq
    const aiResponse = await getCareerAdvice(
      message,
      conversationMessages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
      userProfile ? {
        userName: userProfile.name,
        currentRole: userProfile.currentRole,
        yearsExperience: userProfile.yearsExperience,
        skills: userProfile.skills?.map((s) => s.name),
        careerGoal: userProfile.careerGoal,
        learningHistory: userProfile.learningHistory?.map((h) => h.course),
      } : undefined
    );

    // Create or update conversation
    const newMessages: ConversationMessage[] = [
      ...conversationMessages,
      {
        role: 'user',
        content: message,
        timestamp: new Date(),
      },
      {
        role: 'assistant',
        content: aiResponse,
        timestamp: new Date(),
      },
    ];

    let conversationResult;
    if (conversationId && conversation && ObjectId.isValid(conversationId)) {
      await db.collection('conversations').updateOne(
        { _id: new ObjectId(conversationId) },
        {
          $set: {
            messages: newMessages,
            updatedAt: new Date(),
          },
        }
      );
      conversationResult = { insertedId: new ObjectId(conversationId) };
    } else {
      const newConversation: Conversation = {
        userId,
        messages: newMessages,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      conversationResult = await db.collection('conversations').insertOne(newConversation);
    }

    return NextResponse.json(
      {
        success: true,
        conversationId: conversationId || conversationResult.insertedId?.toString(),
        message: {
          role: 'assistant',
          content: aiResponse,
          timestamp: new Date(),
        },
      },
      { status: 200 }
    );

    // Check if user is asking for career path and generate one if needed
    await generateCareerPathIfNeeded(db, userId, message, userProfile);

    // Detect progress updates and update analytics
    await updateProgressAnalytics(db, userId, message, userProfile);
  } catch (error) {
    console.error('Chat API error:', error);
    return NextResponse.json({ error: 'Failed to process message' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const { db } = await connectToDatabase();
    const { searchParams } = new URL(req.url);
    const conversationId = searchParams.get('conversationId');
    const userId = searchParams.get('userId');

    if (conversationId) {
      let conversation = null;
      try {
        if (ObjectId.isValid(conversationId)) {
          conversation = await db.collection('conversations').findOne({
            _id: new ObjectId(conversationId),
          });
        }
      } catch (e) {
        console.log('[v0] Error fetching conversation:', conversationId);
      }

      if (!conversation) {
        return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
      }

      return NextResponse.json({ conversation }, { status: 200 });
    }

    if (userId) {
      const conversations = await db
        .collection('conversations')
        .find({ userId })
        .sort({ createdAt: -1 })
        .toArray();

      return NextResponse.json({ conversations }, { status: 200 });
    }

    return NextResponse.json({ error: 'conversationId or userId is required' }, { status: 400 });
  } catch (error) {
    console.error('Chat GET error:', error);
    return NextResponse.json({ error: 'Failed to fetch conversation' }, { status: 500 });
  }
}

// Progress detection and analytics update function
async function updateProgressAnalytics(db: any, userId: string, message: string, userProfile: any) {
  try {
    // Detect progress indicators in user message
    const progressIndicators = [
      'learned', 'completed', 'finished', 'achieved', 'mastered', 'done', 'earned',
      'certificate', 'course', 'training', 'project', 'skill', 'promotion', 'raise'
    ];
    
    const hasProgress = progressIndicators.some(indicator => 
      message.toLowerCase().includes(indicator)
    );

    if (!hasProgress) return;

    // Get existing analytics
    let analytics = await db.collection('analytics').findOne({ userId });
    
    if (!analytics) {
      // Create initial analytics if none exists
      analytics = {
        userId,
        skillProgression: [],
        milestones: [],
        estimatedTimeToGoal: 12,
        pathStages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }

    // Extract skills mentioned in message
    const mentionedSkills = extractSkillsFromMessage(message);
    
    // Update skill progression
    if (mentionedSkills.length > 0) {
      mentionedSkills.forEach(skill => {
        const existingSkill = analytics.skillProgression.find((s: any) => s.skill === skill);
        if (existingSkill) {
          existingSkill.level = Math.min(5, existingSkill.level + 1);
          existingSkill.lastUpdated = new Date();
        } else {
          analytics.skillProgression.push({
            skill,
            level: 2,
            lastUpdated: new Date(),
          });
        }
      });
    }

    // Update milestones - mark recent milestones as completed
    const today = new Date();
    analytics.milestones = analytics.milestones.map((milestone: any) => {
      const targetDate = new Date(milestone.targetDate);
      if (targetDate <= today && !milestone.completed) {
        return { ...milestone, completed: true };
      }
      return milestone;
    });

    // Reduce estimated time based on progress
    if (hasProgress) {
      analytics.estimatedTimeToGoal = Math.max(1, analytics.estimatedTimeToGoal - 1);
    }

    // Update path stages progress
    analytics.pathStages = analytics.pathStages.map((stage: any) => {
      if (stage.progress < 100 && hasProgress) {
        return { ...stage, progress: Math.min(100, stage.progress + 10) };
      }
      return stage;
    });

    analytics.updatedAt = new Date();

    // Save updated analytics
    await db.collection('analytics').updateOne(
      { userId },
      { $set: analytics },
      { upsert: true }
    );

    console.log('Updated analytics for user:', userId);
  } catch (error) {
    console.error('Error updating progress analytics:', error);
  }
}

// Extract skills from user message
function extractSkillsFromMessage(message: string): string[] {
  const commonSkills = [
    'javascript', 'python', 'react', 'nodejs', 'typescript', 'html', 'css',
    'leadership', 'communication', 'project management', 'data analysis',
    'machine learning', 'aws', 'docker', 'kubernetes', 'git', 'sql',
    'agile', 'scrum', 'testing', 'design', 'marketing', 'sales'
  ];
  
  const foundSkills: string[] = [];
  const lowerMessage = message.toLowerCase();
  
  commonSkills.forEach(skill => {
    if (lowerMessage.includes(skill)) {
      foundSkills.push(skill);
    }
  });
  
  return foundSkills;
}

// Generate career path when user asks for it
async function generateCareerPathIfNeeded(db: any, userId: string, message: string, userProfile: any) {
  try {
    console.log('Checking for career path request:', message.toLowerCase());
    
    const careerPathKeywords = [
      'career path', 'path to goal', 'how to reach', 'steps to become', 'roadmap',
      'career plan', 'journey to', 'what should i learn', 'career progression',
      'generate my career path', 'create a roadmap', 'show me the steps'
    ];
    
    const isAskingForPath = careerPathKeywords.some(keyword => 
      message.toLowerCase().includes(keyword)
    );

    console.log('Is asking for path:', isAskingForPath, 'User profile exists:', !!userProfile);

    if (!isAskingForPath || !userProfile) return;

    // Check if analytics already exist
    const existingAnalytics = await db.collection('analytics').findOne({ userId });
    console.log('Existing analytics:', existingAnalytics);
    
    if (existingAnalytics && existingAnalytics.pathStages && existingAnalytics.pathStages.length > 0) {
      console.log('Career path already exists, skipping generation');
      return; // Already has a career path
    }

    console.log('Generating career path...');

    // Generate career path
    const careerPath = await generateCareerPath(
      userProfile.currentRole || 'Current Role',
      userProfile.careerGoal || 'Target Role',
      userProfile.yearsExperience || 0,
      userProfile.skills?.map((s: any) => s.name) || []
    );

    console.log('Generated career path:', careerPath);

    // Generate milestones
    const milestones = await generateMilestones({
      currentRole: userProfile.currentRole,
      careerGoal: userProfile.careerGoal,
      skills: userProfile.skills?.map((s: any) => s.name),
    }, careerPath.estimatedTotalMonths);

    console.log('Generated milestones:', milestones);

    // Create/update analytics with career path
    const analytics: CareerAnalytics = {
      userId,
      skillProgression: [],
      milestones: milestones,
      estimatedTimeToGoal: careerPath.estimatedTotalMonths,
      pathStages: careerPath.stages.map((stage, idx) => ({
        stage: stage.stage,
        description: stage.description,
        progress: idx === 0 ? 20 : 0, // First stage partially complete
        estimatedMonths: stage.estimatedMonths,
      })),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    console.log('Saving analytics:', analytics);

    await db.collection('analytics').updateOne(
      { userId },
      { $set: analytics },
      { upsert: true }
    );

    console.log('Generated career path for user:', userId);
  } catch (error) {
    console.error('Error generating career path:', error);
  }
}
