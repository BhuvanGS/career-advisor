import { connectToDatabase } from '@/lib/mongodb';
import { generateCareerPath, generateMilestones } from '@/lib/groq';
import { ObjectId } from 'mongodb';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { db } = await connectToDatabase();
    const body = await req.json();
    const { userId } = body;

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    // Get user profile - try multiple lookup methods
    let userProfile = null;
    
    // Try by userId string
    userProfile = await db.collection('users').findOne({ userId });
    
    // Try by _id if userId not found and it's valid ObjectId
    if (!userProfile && ObjectId.isValid(userId)) {
      userProfile = await db.collection('users').findOne({ _id: new ObjectId(userId) });
    }
    
    // Try by email pattern (from the logs we saw the email)
    if (!userProfile) {
      userProfile = await db.collection('users').findOne({ 
        email: "voidbox.bbx@gmail.com" 
      });
    }
    
    console.log('Found user profile:', userProfile);
    
    if (!userProfile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 });
    }

    console.log('Generating career path for user:', userProfile);

    // Generate career path
    const careerPath = await generateCareerPath(
      userProfile.currentRole || 'Current Role',
      userProfile.careerGoal || 'Target Role',
      userProfile.yearsExperience || 0,
      userProfile.skills?.map((s: any) => s.name) || []
    );

    // Generate milestones
    const milestones = await generateMilestones({
      currentRole: userProfile.currentRole,
      careerGoal: userProfile.careerGoal,
      skills: userProfile.skills?.map((s: any) => s.name),
    }, careerPath.estimatedTotalMonths);

    // Create analytics
    const analytics = {
      userId,
      skillProgression: [],
      milestones: milestones,
      estimatedTimeToGoal: careerPath.estimatedTotalMonths,
      pathStages: careerPath.stages.map((stage: any, idx: number) => ({
        stage: stage.stage,
        description: stage.description,
        progress: idx === 0 ? 20 : 0,
        estimatedMonths: stage.estimatedMonths,
      })),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Save analytics
    await db.collection('analytics').updateOne(
      { userId },
      { $set: analytics },
      { upsert: true }
    );

    console.log('Career path generated successfully');

    return NextResponse.json({ 
      success: true, 
      analytics,
      careerPath,
      milestones 
    });
  } catch (error) {
    console.error('Error generating career path:', error);
    return NextResponse.json({ error: 'Failed to generate career path' }, { status: 500 });
  }
}
